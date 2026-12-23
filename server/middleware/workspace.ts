import type { NextFunction, Request, RequestHandler, Response } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { merchants, payProjects } from "../../shared/schema.js";
import { requireDb } from "../db.js";
import { requireApiKey } from "./apiKeyAuth.js";

export const hasKey = (req: Request) => !!(req.get("authorization") || req.get("x-api-key"));

/** Dashboard-only handler that shares its address with an API route: requests with a key move on to that route. */
export const sessionOnly: RequestHandler = (req, _res, next) => hasKey(req) ? next("route") : next();

/** The signed-in person must own the business that is open. */
export async function requireOwner(req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  if (!req.session?.merchantId || !req.session.userId) return res.status(401).json({ error: "Sign in first." });
  try {
    const [merchant] = await requireDb().select().from(merchants)
      .where(and(eq(merchants.id, req.session.merchantId), eq(merchants.userId, req.session.userId)));
    if (!merchant) return res.status(403).json({ error: "Merchant owner access required." });
    req.merchant = merchant;
    next();
  } catch {
    res.status(503).json({ error: "Merchant unavailable." });
  }
}

/** The same route serves an API key, or the owner in the dashboard with ?mode=test or ?mode=live. */
export function requireWorkspace(req: Request, res: Response, next: NextFunction) {
  if (hasKey(req)) return requireApiKey(req, res, next);
  return requireOwner(req, res, () => {
    req.apiKeyMode = req.query.mode === "live" ? "live" : "test";
    next();
  });
}

export class ProjectError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/**
 * Which project a new record belongs to. A project key always writes to its own project.
 * Anyone else may name one of the business's open projects, or none.
 */
export async function projectFor(req: Request, asked?: string | null): Promise<string | null> {
  if (req.apiKeyProjectId) {
    if (asked && asked !== req.apiKeyProjectId) throw new ProjectError(403, "This key belongs to another project.");
    return req.apiKeyProjectId;
  }
  if (!asked) return null;
  const [project] = await requireDb().select({ id: payProjects.id }).from(payProjects)
    .where(and(eq(payProjects.id, asked), eq(payProjects.merchantId, req.merchant!.id), isNull(payProjects.archivedAt)));
  if (!project) throw new ProjectError(404, "Project not found.");
  return project.id;
}
