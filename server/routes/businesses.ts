import type { Express } from "express";
import { z } from "zod";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { requireDb } from "../db.js";
import { merchantProfiles, merchants, treasuryBalances } from "../../shared/schema.js";
import { generateWebhookSecret, legacyMerchantReference } from "../storage.js";
import { rateLimit } from "../middleware/rateLimit.js";

const MAX_BUSINESSES = 10;

/** One sign-in, several legal entities. Each has its own verification, wallet, payments and keys. */
export function registerBusinessRoutes(app: Express) {
  app.get("/api/businesses", rateLimit, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!req.session.userId) return res.status(401).json({ error: "Sign in first." });
    try {
      const owned = await requireDb().select().from(merchants).where(eq(merchants.userId, req.session.userId)).orderBy(asc(merchants.createdAt), asc(merchants.id));
      const wallets = owned.flatMap(item => item.walletAddress ? [item.walletAddress.toLowerCase()] : []);
      const profiles = wallets.length ? await requireDb().select().from(merchantProfiles).where(inArray(merchantProfiles.walletAddress, wallets)) : [];
      res.json({ items: owned.map(item => {
        const profile = profiles.find(entry => entry.walletAddress === item.walletAddress?.toLowerCase());
        return { id: item.id, name: profile?.businessName || item.name, logoUrl: profile?.logoUrl ?? item.logoUrl, verified: item.status === "verified", current: item.id === req.session.merchantId };
      }) });
    } catch {
      res.status(503).json({ error: "Your businesses could not load. Please try again." });
    }
  });

  app.post("/api/businesses", rateLimit, async (req, res) => {
    const userId = req.session.userId;
    if (!userId) return res.status(401).json({ error: "Sign in first." });
    const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a business name of 2 to 80 characters." });
    try {
      const created = await requireDb().transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"businesses:" + userId}))`);
        const [{ total }] = await tx.select({ total: count() }).from(merchants).where(eq(merchants.userId, userId));
        if (total >= MAX_BUSINESSES) return null;
        const [business] = await tx.insert(merchants).values({ userId, name: parsed.data.name, apiKey: legacyMerchantReference(), webhookSecret: generateWebhookSecret() }).returning();
        await tx.insert(treasuryBalances).values(["USDC", "EURC"].map(currency => ({ merchantId: business.id, currency, balance: "0" })));
        return business;
      });
      if (!created) return res.status(409).json({ error: `One sign-in can hold ${MAX_BUSINESSES} businesses.` });
      req.session.merchantId = created.id;
      req.session.save(error => error ? res.status(503).json({ error: "The business was created. Sign in again to open it." })
        : res.status(201).json({ id: created.id, name: created.name, verified: false, current: true }));
    } catch {
      res.status(503).json({ error: "Could not create the business. Please try again." });
    }
  });

  app.post("/api/businesses/:id/open", rateLimit, async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Sign in first." });
    try {
      const [business] = await requireDb().select({ id: merchants.id }).from(merchants).where(and(eq(merchants.id, req.params.id), eq(merchants.userId, req.session.userId)));
      if (!business) return res.status(404).json({ error: "Business not found." });
      req.session.merchantId = business.id;
      // A wallet-link request belongs to the business that was open when it started.
      delete req.session.walletLogin;
      req.session.save(error => error ? res.status(503).json({ error: "Could not switch. Please try again." }) : res.json({ id: business.id }));
    } catch {
      res.status(503).json({ error: "Could not switch. Please try again." });
    }
  });
}
