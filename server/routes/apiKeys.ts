import type { RequestHandler as Handler } from "express";
const route =
  (fn: Handler): Handler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(() =>
      res
        .status(503)
        .json({
          error:
            "Catalog or API key storage unavailable. Check the database migration.",
        }),
    );
  };
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { requireDb } from "../db.js";
import { merchants, payAccess } from "../../shared/schema.js";
import { permissions } from "../../shared/payAccess.js";
import { requireApiKey, digestKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const settings = z
  .object({
    mode: z.enum(["test", "live"]),
    permissions: z.array(z.enum(permissions)).max(permissions.length),
  })
  .strict()
  .refine(
    (v) => v.mode === "live" || !v.permissions.includes("webhooks:manage"),
  );
const view = {
  display: payAccess.display,
  mode: payAccess.mode,
  permissions: payAccess.permissions,
  createdAt: payAccess.createdAt,
};
const path = "/api/developers/api-keys";
const owner: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!req.session?.merchantId || !req.session.userId)
    return res.status(401).json({ error: "Sign in first." });
  try {
    const [merchant] = await requireDb()
      .select()
      .from(merchants)
      .where(
        and(
          eq(merchants.id, req.session.merchantId),
          eq(merchants.userId, req.session.userId),
        ),
      );
    if (!merchant)
      return res.status(403).json({ error: "Merchant owner access required." });
    req.merchant = merchant;
    next();
  } catch {
    res.status(503).json({ error: "Merchant unavailable." });
  }
};
export function registerApiKeyRoutes(app: Express) {
  app.get(
    path,
    owner,
    rateLimit,
    route(async (req, res) => {
      const [record] = await requireDb()
        .select(view)
        .from(payAccess)
        .where(eq(payAccess.merchantId, req.merchant!.id));
      res.json(record ? [record] : []);
    }),
  );
  app.post(
    path + "/create",
    owner,
    rateLimit,
    route(async (req, res) => {
      const parsed = settings.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({ error: "Check the selected mode and permissions." });
      if (parsed.data.mode === "live" && req.merchant!.status !== "verified")
        return res.status(403).json({ error: "Verify your business first." });
      const key = "pay_" + randomBytes(32).toString("hex");
      const [created] = await requireDb()
        .insert(payAccess)
        .values({
          ...parsed.data,
          merchantId: req.merchant!.id,
          digest: digestKey(key),
          display: "pay_…" + key.slice(-6),
        })
        .onConflictDoNothing()
        .returning(view);
      if (!created)
        return res
          .status(409)
          .json({
            error:
              "This workspace already has a key. Revoke it before creating another.",
          });
      res.status(201).json({ ...created, key });
    }),
  );
  app.put(
    path,
    owner,
    rateLimit,
    route(async (req, res) => {
      const parsed = settings.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({ error: "Invalid permissions." });
      const [updated] = await requireDb()
        .update(payAccess)
        .set({ permissions: parsed.data.permissions })
        .where(
          and(
            eq(payAccess.merchantId, req.merchant!.id),
            eq(payAccess.mode, parsed.data.mode),
          ),
        )
        .returning(view);
      if (!updated)
        return res
          .status(409)
          .json({ error: "Key unavailable or mode changed." });
      res.json(updated);
    }),
  );
  app.delete(
    path,
    owner,
    rateLimit,
    route(async (req, res) => {
      await requireDb()
        .delete(payAccess)
        .where(eq(payAccess.merchantId, req.merchant!.id));
      res.json({ revoked: true });
    }),
  );
  app.get("/api/test", requireApiKey, rateLimit, (req, res) =>
    res.json({ status: "ok", mode: req.apiKeyMode }),
  );
}
