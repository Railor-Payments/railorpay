import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { and, count, desc, eq } from "drizzle-orm";
import { requireDb } from "../db.js";
import { payAccess, payProjects } from "../../shared/schema.js";
import { permissions } from "../../shared/payAccess.js";
import { requireApiKey, digestKey } from "../middleware/apiKeyAuth.js";
import { ProjectError, projectFor, requireOwner } from "../middleware/workspace.js";
import { rateLimit } from "../middleware/rateLimit.js";

const MAX_KEYS = 50;
const route =
  (fn: RequestHandler): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((error) =>
      error instanceof ProjectError
        ? res.status(error.status).json({ error: error.message })
        : res.status(503).json({ error: "API key storage unavailable. Check the database migration." }),
    );
  };

const granted = z.array(z.enum(permissions)).min(1).max(permissions.length).transform((list) => Array.from(new Set(list)));
const creation = z
  .object({
    mode: z.enum(["test", "live"]),
    permissions: granted,
    name: z.string().trim().max(60).optional(),
    projectId: z.string().max(64).nullable().optional(),
  })
  .strict()
  .refine((v) => v.mode === "live" || !v.permissions.includes("webhooks:manage"));
const change = z.object({ name: z.string().trim().max(60).optional(), permissions: granted.optional() }).strict()
  .refine((v) => v.name !== undefined || v.permissions !== undefined);
const view = {
  id: payAccess.id,
  name: payAccess.name,
  projectId: payAccess.projectId,
  display: payAccess.display,
  mode: payAccess.mode,
  permissions: payAccess.permissions,
  lastUsedAt: payAccess.lastUsedAt,
  createdAt: payAccess.createdAt,
};
const path = "/api/developers/api-keys";

export function registerApiKeyRoutes(app: Express) {
  app.get(
    path,
    requireOwner,
    rateLimit,
    route(async (req, res) => {
      res.json(await requireDb().select(view).from(payAccess)
        .where(eq(payAccess.merchantId, req.merchant!.id)).orderBy(desc(payAccess.createdAt)));
    }),
  );
  app.post(
    path + "/create",
    requireOwner,
    rateLimit,
    route(async (req, res) => {
      const parsed = creation.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({ error: "Check the selected mode and permissions." });
      const { mode, name } = parsed.data;
      if (mode === "live" && req.merchant!.status !== "verified")
        return res.status(403).json({ error: "Verify your business first." });
      const projectId = await projectFor(req, parsed.data.projectId);
      const [{ total }] = await requireDb().select({ total: count() }).from(payAccess).where(eq(payAccess.merchantId, req.merchant!.id));
      if (total >= MAX_KEYS) return res.status(409).json({ error: "Revoke a key you no longer use before creating another." });
      const key = "pay_" + randomBytes(32).toString("hex");
      const [created] = await requireDb()
        .insert(payAccess)
        .values({
          mode,
          permissions: parsed.data.permissions,
          name: name || null,
          projectId,
          merchantId: req.merchant!.id,
          digest: digestKey(key),
          display: "pay_…" + key.slice(-6),
        })
        .returning(view);
      res.status(201).json({ ...created, key });
    }),
  );
  app.patch(
    path + "/:id",
    requireOwner,
    rateLimit,
    route(async (req, res) => {
      const parsed = change.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({ error: "Invalid permissions." });
      const mine = and(eq(payAccess.id, req.params.id), eq(payAccess.merchantId, req.merchant!.id));
      const [current] = await requireDb().select(view).from(payAccess).where(mine);
      if (!current) return res.status(404).json({ error: "Key not found." });
      if (current.mode === "test" && parsed.data.permissions?.includes("webhooks:manage"))
        return res.status(400).json({ error: "Webhooks need a live key." });
      const [updated] = await requireDb()
        .update(payAccess)
        .set({ ...(parsed.data.name === undefined ? {} : { name: parsed.data.name || null }), ...(parsed.data.permissions ? { permissions: parsed.data.permissions } : {}) })
        .where(mine)
        .returning(view);
      res.json(updated);
    }),
  );
  app.delete(
    path + "/:id",
    requireOwner,
    rateLimit,
    route(async (req, res) => {
      const [gone] = await requireDb()
        .delete(payAccess)
        .where(and(eq(payAccess.id, req.params.id), eq(payAccess.merchantId, req.merchant!.id)))
        .returning({ id: payAccess.id });
      if (!gone) return res.status(404).json({ error: "Key not found." });
      res.json({ revoked: true });
    }),
  );
  app.get("/api/test", requireApiKey, rateLimit, (req, res) =>
    res.json({ status: "ok", mode: req.apiKeyMode }),
  );
  /** What the calling key is: its business, project, mode and permissions. */
  app.get("/api/me", requireApiKey, rateLimit, route(async (req, res) => {
    const [project] = req.apiKeyProjectId
      ? await requireDb().select({ id: payProjects.id, name: payProjects.name, domain: payProjects.domain }).from(payProjects).where(eq(payProjects.id, req.apiKeyProjectId))
      : [];
    res.json({
      mode: req.apiKeyMode,
      permissions: req.apiKey!.permissions,
      key: { name: req.apiKey!.name, display: req.apiKey!.display },
      business: { id: req.merchant!.id, name: req.merchant!.name, verified: req.merchant!.status === "verified" },
      project: project ?? null,
    });
  }));
}
