import { receivingAddress } from "../services/receivingAddress.js";
import type { Request, Response, NextFunction } from "express";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { payAccess, merchants } from "../../shared/schema.js";
import { needed } from "../../shared/payAccess.js";
import { requireDb } from "../db.js";

declare module "express-serve-static-core" {
  interface Request {
    merchant?: typeof merchants.$inferSelect;
    apiKeyMode?: "test" | "live";
  }
}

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
      .select({
        merchant: merchants,
        mode: payAccess.mode,
        permissions: payAccess.permissions,
      })
      .from(payAccess)
      .innerJoin(merchants, eq(merchants.id, payAccess.merchantId))
      .where(eq(payAccess.digest, digestKey(token)))
      .limit(1);
    if (!record)
      return res.status(401).json({ error: "Invalid or revoked API key." });
    if(record.mode==="live" && record.merchant.status!=="verified")return res.status(403).json({error:"Live access requires a verified workspace."});
    const scopes = needed(String(req.route?.path), req.method);
    if (
      !scopes ||
      scopes.some((p) => !record.permissions.includes(p)) ||
      (record.mode === "test" && scopes.includes("webhooks:manage"))
    )
      return res
        .status(403)
        .json({
          error: "Key does not allow this operation.",
          required: scopes,
        });
    if (
      !record.permissions.includes("wallets:override") &&
      (req.body?.solanaWallet ||
        (req.body?.merchantWallet &&
          String(req.body.merchantWallet).toLowerCase() !==
            (await receivingAddress(record.merchant))?.toLowerCase()))
    )
      return res
        .status(403)
        .json({ error: "Enable custom receiving wallets first." });
    req.merchant = record.merchant;
    req.apiKeyMode = record.mode;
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
