/**
 * Webhook Routes
 * Handles webhook subscription management and dispatch
 */

import type { Express } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { storage } from "../storage.js";
import { generateWebhookSecret } from "../storage.js";
import { getWebhookEvents } from "../services/webhookService.js";
import { ProjectError, projectFor } from "../middleware/workspace.js";
import { publicUrlProblem } from "../lib/publicHttp.js";
import type { Request } from "express";

const endpointUrl = z.string().max(2048).superRefine((value, context) => {
  const problem = publicUrlProblem(value);
  if (problem) context.addIssue({ code: "custom", message: problem });
});

const createWebhookSubscriptionSchema = z.object({
  url: endpointUrl,
  events: z.array(z.string()).min(1, "At least one event type is required"),
  projectId: z.string().max(64).nullable().optional(),
});

const updateWebhookSubscriptionSchema = z.object({
  url: endpointUrl.optional(),
  events: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

/** A project key only reaches its own project's webhooks. */
const reachable = (req: Request, subscription?: { merchantId: string; projectId: string | null }) =>
  !!subscription && subscription.merchantId === req.merchant!.id && (!req.apiKeyProjectId || subscription.projectId === req.apiKeyProjectId);

export function registerWebhookRoutes(app: Express) {
  // Create webhook subscription
  app.post("/api/webhooks/subscriptions", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const result = createWebhookSubscriptionSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const subscription = await storage.createWebhookSubscription({
        merchantId: req.merchant.id,
        url: result.data.url,
        events: result.data.events,
        projectId: await projectFor(req, result.data.projectId),
        secret: generateWebhookSecret(),
        active: true,
      });

      // Invalidate cache
      const { cache, cacheKeys } = await import("../lib/cache.js");
      cache.delete(cacheKeys.webhookSubscriptions(req.merchant.id));

      res.json({
        id: subscription.id,
        url: subscription.url,
        events: subscription.events,
        active: subscription.active,
        projectId: subscription.projectId,
        createdAt: subscription.createdAt,
        secret: subscription.secret, // Return secret only on creation
      });
    } catch (error) {
      if (error instanceof ProjectError) return res.status(error.status).json({ error: error.message });
      console.error("Create webhook subscription error:", error);
      res.status(500).json({ error: "Failed to create webhook subscription" });
    }
  });

  // Get webhook subscriptions
  app.get("/api/webhooks/subscriptions", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const subscriptions = (await storage.getWebhookSubscriptions(req.merchant.id)).filter((sub) => reachable(req, sub));

      const response = subscriptions.map((sub) => ({
        id: sub.id,
        url: sub.url,
        events: sub.events,
        active: sub.active,
        projectId: sub.projectId,
        createdAt: sub.createdAt,
        // Don't return secret
      }));

      res.json(response);
    } catch (error) {
      console.error("Get webhook subscriptions error:", error);
      res.status(500).json({ error: "Failed to get webhook subscriptions" });
    }
  });

  // Update webhook subscription
  app.put("/api/webhooks/subscriptions/:id", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const result = updateWebhookSubscriptionSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const subscription = await storage.getWebhookSubscription(req.params.id);
      if (!subscription || !reachable(req, subscription)) {
        return res.status(404).json({ error: "Webhook subscription not found" });
      }

      const updated = await storage.updateWebhookSubscription(req.params.id, result.data);

      // Invalidate cache
      const { cache, cacheKeys } = await import("../lib/cache.js");
      if (subscription) {
        cache.delete(cacheKeys.webhookSubscriptions(subscription.merchantId));
      }

      res.json({
        id: updated?.id,
        url: updated?.url,
        events: updated?.events,
        active: updated?.active,
      });
    } catch (error) {
      console.error("Update webhook subscription error:", error);
      res.status(500).json({ error: "Failed to update webhook subscription" });
    }
  });

  // Delete webhook subscription
  app.delete("/api/webhooks/subscriptions/:id", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const subscription = await storage.getWebhookSubscription(req.params.id);
      if (!subscription || !reachable(req, subscription)) {
        return res.status(404).json({ error: "Webhook subscription not found" });
      }

      await storage.deleteWebhookSubscription(req.params.id);

      // Invalidate cache
      const { cache, cacheKeys } = await import("../lib/cache.js");
      if (subscription) {
        cache.delete(cacheKeys.webhookSubscriptions(subscription.merchantId));
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Delete webhook subscription error:", error);
      res.status(500).json({ error: "Failed to delete webhook subscription" });
    }
  });

  // Get webhook events
  app.get("/api/webhooks/events", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 100, 1), 500);
      const events = await getWebhookEvents(req.merchant.id, limit, req.apiKeyProjectId ?? undefined);

      res.json(events);
    } catch (error) {
      console.error("Get webhook events error:", error);
      res.status(500).json({ error: "Failed to get webhook events" });
    }
  });
}

