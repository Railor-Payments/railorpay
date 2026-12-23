import { randomBytes } from "node:crypto";
import type { Express, Request, RequestHandler } from "express";
import { z } from "zod";
import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import { requireDb } from "../db.js";
import { payAccess, payProducts, payProjects, webhookSubscriptions, type PayProject } from "../../shared/schema.js";
import { domainFilePath, domainRecordName, domainRecordValue, normalizeDomain } from "../../shared/domain.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { requireWorkspace } from "../middleware/workspace.js";
import { checkDomain } from "../services/domainCheck.js";

const url = "/api/projects";
const MAX_PROJECTS = 25;

const input = z.object({
  name: z.string().trim().min(2).max(80),
  domain: z.string().trim().max(300).nullable().optional(),
  logoUrl: z.string().url().max(2048).startsWith("https://").nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  supportEmail: z.string().trim().email().max(254).nullable().optional(),
}).strict();

const newToken = () => randomBytes(20).toString("hex");
const taken = (error: unknown): string | undefined => {
  const cause = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const found = cause?.code === "23505" ? cause : cause?.cause?.code === "23505" ? cause.cause : undefined;
  return found && (found.constraint ?? "unique");
};

const route = (fn: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(error => {
    const constraint = taken(error);
    if (constraint === "pay_projects_domain") return res.status(409).json({ error: "This domain is already verified on another project." });
    if (constraint) return res.status(409).json({ error: "You already have a project with this name." });
    console.error("Project request failed:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Projects are unavailable. Please try again." });
  });
};

/** What merchants and their servers see. The code to publish is shown until the domain is verified. */
export function projectView(project: PayProject) {
  const { id, name, domain, logoUrl, color, supportEmail, createdAt, archivedAt } = project;
  return {
    id, name, domain, domainVerified: !!project.domainVerifiedAt, domainVerifiedAt: project.domainVerifiedAt,
    logoUrl, color, supportEmail, createdAt, archivedAt,
    verification: domain && !project.domainVerifiedAt ? {
      dns: { type: "TXT", name: domainRecordName(domain), value: domainRecordValue(project.domainToken) },
      file: { url: "https://" + domain + domainFilePath, content: domainRecordValue(project.domainToken) },
    } : null,
  };
}

/** Projects of this business. A project key only ever sees its own. */
const mine = (req: Request) => and(
  eq(payProjects.merchantId, req.merchant!.id),
  isNull(payProjects.archivedAt),
  req.apiKeyProjectId ? eq(payProjects.id, req.apiKeyProjectId) : undefined,
);

export function registerProjectRoutes(app: Express, check: typeof checkDomain = checkDomain) {
  const auth = [rateLimit, requireWorkspace];
  // A project with a verified domain is what customers see on live checkouts, so a test key may not change it.
  const locked = (req: Request, project: PayProject) => !!req.apiKey && req.apiKeyMode === "test" && !!project.domainVerifiedAt;

  app.get(url, ...auth, route(async (req, res) => {
    const items = await requireDb().select().from(payProjects).where(mine(req)).orderBy(asc(payProjects.createdAt));
    res.json({ items: items.map(projectView) });
  }));

  app.get(url + "/:id", ...auth, route(async (req, res) => {
    const [project] = await requireDb().select().from(payProjects).where(and(mine(req), eq(payProjects.id, req.params.id)));
    if (!project) return res.status(404).json({ error: "Project not found." });
    res.json(projectView(project));
  }));

  app.post(url, ...auth, route(async (req, res) => {
    if (req.apiKeyProjectId) return res.status(403).json({ error: "This key belongs to one project. Use a key for the whole business to add projects." });
    const parsed = input.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a project name of 2 to 80 characters, and valid optional details." });
    const domain = parsed.data.domain ? normalizeDomain(parsed.data.domain) : null;
    if (parsed.data.domain && !domain) return res.status(400).json({ error: "Enter a public domain such as acme.com." });
    const [{ total }] = await requireDb().select({ total: count() }).from(payProjects).where(and(eq(payProjects.merchantId, req.merchant!.id), isNull(payProjects.archivedAt)));
    if (total >= MAX_PROJECTS) return res.status(409).json({ error: `A business can have ${MAX_PROJECTS} projects. Archive one first.` });
    const [project] = await requireDb().insert(payProjects).values({ ...parsed.data, domain, merchantId: req.merchant!.id, domainToken: newToken() }).returning();
    res.status(201).json(projectView(project));
  }));

  app.patch(url + "/:id", ...auth, route(async (req, res) => {
    const parsed = input.partial().strict().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) return res.status(400).json({ error: "Check the project details." });
    const { domain: typed, ...details } = parsed.data;
    const domain = typed ? normalizeDomain(typed) : typed === undefined ? undefined : null;
    if (typed && !domain) return res.status(400).json({ error: "Enter a public domain such as acme.com." });
    const result = await requireDb().transaction(async tx => {
      const [current] = await tx.select().from(payProjects).where(and(mine(req), eq(payProjects.id, req.params.id))).for("update");
      if (!current) return null;
      if (locked(req, current)) return "locked" as const;
      // A different domain has to be proven again, with a new code.
      const moved = domain !== undefined && domain !== current.domain ? { domain, domainToken: newToken(), domainVerifiedAt: null, domainMethod: null } : {};
      if (!Object.keys(details).length && !Object.keys(moved).length) return current;
      const [updated] = await tx.update(payProjects).set({ ...details, ...moved }).where(eq(payProjects.id, current.id)).returning();
      return updated;
    });
    if (!result) return res.status(404).json({ error: "Project not found." });
    if (result === "locked") return res.status(403).json({ error: "This project is live. Use a live key or the dashboard to change it." });
    res.json(projectView(result));
  }));

  app.post(url + "/:id/verify-domain", ...auth, route(async (req, res) => {
    const [project] = await requireDb().select().from(payProjects).where(and(mine(req), eq(payProjects.id, req.params.id)));
    if (!project) return res.status(404).json({ error: "Project not found." });
    if (project.domainVerifiedAt) return res.json(projectView(project));
    if (!project.domain) return res.status(400).json({ error: "Add a domain to this project first." });
    const method = await check(project.domain, project.domainToken);
    if (!method) return res.status(422).json({ error: "We could not find the code on " + project.domain + " yet. DNS changes can take a few minutes to appear.", verification: projectView(project).verification });
    // The domain may have been edited while we were looking.
    const [verified] = await requireDb().update(payProjects).set({ domainVerifiedAt: new Date(), domainMethod: method })
      .where(and(eq(payProjects.id, project.id), eq(payProjects.domain, project.domain), eq(payProjects.domainToken, project.domainToken), isNull(payProjects.archivedAt))).returning();
    if (!verified) return res.status(409).json({ error: "The project changed during the check. Try again." });
    res.json(projectView(verified));
  }));

  app.delete(url + "/:id", ...auth, route(async (req, res) => {
    if (req.apiKeyProjectId) return res.status(403).json({ error: "A project key cannot archive its own project." });
    const result = await requireDb().transaction(async tx => {
      const [current] = await tx.select().from(payProjects).where(and(mine(req), eq(payProjects.id, req.params.id))).for("update");
      if (!current) return null;
      if (locked(req, current)) return "locked" as const;
      await tx.update(payProjects).set({ archivedAt: new Date() }).where(eq(payProjects.id, current.id));
      const keys = await tx.delete(payAccess).where(eq(payAccess.projectId, current.id)).returning({ id: payAccess.id });
      await tx.update(payProducts).set({ active: false }).where(eq(payProducts.projectId, current.id));
      const hooks = await tx.select({ id: webhookSubscriptions.id }).from(webhookSubscriptions).where(eq(webhookSubscriptions.projectId, current.id));
      if (hooks.length) await tx.update(webhookSubscriptions).set({ active: false }).where(inArray(webhookSubscriptions.id, hooks.map(hook => hook.id)));
      return { archived: true, keysRevoked: keys.length, webhooksStopped: hooks.length };
    });
    if (!result) return res.status(404).json({ error: "Project not found." });
    if (result === "locked") return res.status(403).json({ error: "This project is live. Use a live key or the dashboard to archive it." });
    res.json(result);
  }));
}
