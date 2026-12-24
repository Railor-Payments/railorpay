import { BLOCKED, isBlocked } from "../services/blockedMerchants.js";
import { receivingAddress } from "../services/receivingAddress.js";
import type { Request, Response, NextFunction } from "express";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { payAccess, payProjects, merchants } from "../../shared/schema.js";
import { needed } from "../../shared/payAccess.js";
import { requireDb } from "../db.js";

declare module "express-serve-static-core" {
  interface Request {
    merchant?: typeof merchants.$inferSelect;
    apiKeyMode?: "test" | "live";
    /** Set when the key only works for one project. */
    apiKeyProjectId?: string | null;
    apiKey?: { id: string; name: string | null; display: string; permissions: string[] };
  }
}

const USED_EVERY = 5 * 60 * 1000;

export function digestKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export async function requireApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token =
    req.get("Authorization")?.replace(/^Bearer /i, "") || req.get("x-api-key");
  if (!token || !/^pay_[a-f0-9]{64}$/.test(token))
    return res
      .status(401)
      .json({ error: "Use a pay_ key in the Authorization header." });
  try {
    const [record] = await requireDb()
      .select({ merchant: merchants, key: payAccess, archivedAt: payProjects.archivedAt })
      .from(payAccess)
      .innerJoin(merchants, eq(merchants.id, payAccess.merchantId))
      .leftJoin(payProjects, eq(payProjects.id, payAccess.projectId))
      .where(eq(payAccess.digest, digestKey(token)))
      .limit(1);
    if (!record || record.archivedAt)
      return res.status(401).json({ error: "Invalid or revoked API key." });
    const { key, merchant } = record;
    if (req.method !== "GET" && await isBlocked(merchant.id, merchant.walletAddress)) return res.status(403).json({ error: BLOCKED });
    if (key.mode === "live" && merchant.status !== "verified") return res.status(403).json({ error: "Live access requires a verified workspace." });
    const scopes = needed(String(req.route?.path), req.method);
    if (
      !scopes ||
      scopes.some((p) => !key.permissions.includes(p)) ||
      (key.mode === "test" && scopes.includes("webhooks:manage"))
    )
      return res
        .status(403)
        .json({
          error: "Key does not allow this operation.",
          required: scopes,
        });
    if (
      !key.permissions.includes("wallets:override") &&
      (req.body?.solanaWallet ||
        (req.body?.merchantWallet &&
          String(req.body.merchantWallet).toLowerCase() !==
            (await receivingAddress(merchant))?.toLowerCase()))
    )
      return res
        .status(403)
        .json({ error: "Enable custom receiving wallets first." });
    if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > USED_EVERY)
      // Only for the "last used" date in the dashboard, so a failure must not refuse the request.
      await requireDb().update(payAccess).set({ lastUsedAt: new Date() }).where(eq(payAccess.id, key.id)).catch(() => {});
    req.merchant = merchant;
    req.apiKeyMode = key.mode;
    req.apiKeyProjectId = key.projectId;
    req.apiKey = { id: key.id, name: key.name, display: key.display, permissions: key.permissions };
    next();
  } catch {
    return res.status(503).json({ error: "Cannot verify API access." });
  }
}

export async function optionalApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (req.get("authorization") || req.get("x-api-key") || req.query.apiKey)
    return requireApiKey(req, res, next);
  next();
}
