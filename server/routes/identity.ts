import { countReferral } from "../aeoReferral.js";
import type { Express, Request } from "express";
import { createHmac, randomInt, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "../db.js";
import { users, merchants, treasuryBalances } from "../../shared/schema.js";
import { legacyMerchantReference, generateWebhookSecret, storage } from "../storage.js";
import { publicOrigin } from "../lib/publicOrigin.js";
import { isOAuthConfigured, isOAuthProvider, buildAuthorizeUrl, completeOAuthExchange } from "../lib/oauth.js";
import { rateLimit } from "../middleware/rateLimit.js";

declare module "express-session" {
  interface SessionData {
    emailLogin?: { email: string; digest: string; expires: number; attempts: number };
    oauth?: { state: string; provider: string; expires: number };
  }
}

const businessEmail = z.string().trim().toLowerCase().email().max(254).refine(e => !e.endsWith(".local"));
const cooldown = new Set<string>();
const key = process.env.SESSION_SECRET || randomBytes(32);
const digest = (req: Request, code: string) => createHmac("sha256", key).update(req.sessionID + ":" + code).digest("hex");
const callback = (provider: string) => publicOrigin() + "/api/auth/oauth/" + provider + "/callback";

async function signIn(req: Request, address: string, name?: string | null) {
  const email = businessEmail.parse(address);
  const existing = await storage.getUserByEmail(email);
  // Legacy registrations did not verify the mailbox. Keep those accounts separate.
  if (existing && existing.password !== "verified-email") return false;
  const merchant = existing ? await storage.getMerchantByUserId(existing.id) : await db.transaction(async tx => {
    const display = name?.trim().slice(0, 80) || email.split("@")[0];
    const [user] = await tx.insert(users).values({ email, name: display, password: "verified-email" }).returning();
    const [workspace] = await tx.insert(merchants).values({
      userId: user.id, name: display, apiKey: legacyMerchantReference(), webhookSecret: generateWebhookSecret()
    }).returning();
    await tx.insert(treasuryBalances).values(["USDC", "EURC"].map(currency => ({
      merchantId: workspace.id, currency, balance: "0"
    })));
    return workspace;
  });
  if (!existing && merchant) await countReferral(req,null,true);
  if (!merchant) throw new Error("Workspace unavailable");
  await new Promise<void>((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
  req.session.userId = merchant.userId;
  req.session.merchantId = merchant.id;
  await new Promise<void>((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));
  return true;
}

export function registerIdentityRoutes(app: Express) {
  app.get("/api/auth/options", (_, res) => res.json({
    google: isOAuthConfigured("google"), github: isOAuthConfigured("github"), email: Boolean(process.env.RESEND_API_KEY)
  }));
  app.post("/api/auth/email", rateLimit, async (req, res) => {
    const parsed = businessEmail.safeParse(req.body?.email);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid business email." });
    const email = parsed.data;
    if (cooldown.has(email)) return res.status(429).json({ error: "Wait a minute before requesting another code." });
    if (!process.env.RESEND_API_KEY) return res.status(503).json({ error: "Email codes are unavailable." });
    cooldown.add(email);
    setTimeout(() => cooldown.delete(email), 60000).unref();
    const code = randomInt(10000000, 100000000).toString();
    try {
      const { Resend } = await import("resend");
      const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: process.env.EMAIL_FROM || "Railor Pay <no-reply@pay.railor.xyz>", to: email,
        subject: "Your Railor Pay sign-in code",
        text: "Enter " + code + " in the browser where you requested it. This code expires in 10 minutes. Never share this code. If you didn't request it, ignore this email."
      });
      if (result.error) throw new Error("Delivery failed");
      req.session.emailLogin = { email, digest: digest(req, code), expires: Date.now() + 600000, attempts: 0 };
      req.session.save(error => error ? res.status(503).json({error:"Please try again."}) : res.json({ok:true}));
    } catch { res.status(503).json({error:"We couldn't send the code. Try again in a minute."}); }
  });
  app.post("/api/auth/email/verify", rateLimit, async (req, res) => {
    const pending = req.session.emailLogin;
    if (!pending || pending.expires <= Date.now() || pending.attempts >= 5) {
      return res.status(400).json({error:"Request a fresh code in this browser."});
    }
    pending.attempts++;
    const code = req.body?.code;
    if (typeof code !== "string" || !/^\d{8}$/.test(code) || digest(req,code) !== pending.digest)
      return res.status(400).json({error:"That code didn't match. Check your email and try again."});
    delete req.session.emailLogin;
    try {
      if (!await signIn(req, pending.email)) return res.status(409).json({error:"Use your existing password for this workspace."});
      res.json({ok:true});
    } catch { res.status(503).json({error:"Could not open your workspace. Please try again."}); }
  });

  app.get("/api/auth/oauth/:provider", rateLimit, (req, res) => {
    const { provider } = req.params;
    if (!isOAuthProvider(provider) || !isOAuthConfigured(provider)) return res.redirect("/login?error=provider");
    const state = randomBytes(32).toString("hex");
    req.session.oauth = {provider, state, expires: Date.now() + 600000};
    req.session.save(err => res.redirect(err ? "/login?error=provider" : buildAuthorizeUrl(provider,callback(provider),state)));
  });
  app.get("/api/auth/oauth/:provider/callback", rateLimit, async (req, res) => {
    const { provider } = req.params;
    const pending = req.session.oauth;
    delete req.session.oauth;
    if (!isOAuthProvider(provider) || !pending || pending.provider !== provider || pending.expires <= Date.now()
      || req.query.state !== pending.state || typeof req.query.code !== "string") return res.redirect("/login?error=provider");
    try {
      const profile = await completeOAuthExchange(provider, req.query.code, callback(provider));
      res.redirect(await signIn(req,profile.email,profile.name) ? "/dashboard" : "/login?error=password");
    } catch { res.redirect("/login?error=provider"); }
  });
}
