/**
 * Subscription Routes
 * Handles subscription management (non-custodial, invoice-based)
 */

import type { Express, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { enforceTestLiveIsolation } from "../middleware/testLiveIsolation.js";
import {
  createSubscription,
  cancelSubscription,
  pauseSubscription,
  resumeSubscription,
  getSubscriptions,
  getSubscriptionCheckout,
  authorizeSubscription,
} from "../services/subscriptionService.js";
import { FEATURE_FLAGS } from "../config.js";
import { storage } from "../storage.js";

const createSubscriptionSchema = z.object({
  customerEmail: z.string().email("Invalid email"),
  customerName: z.string().optional(),
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be positive"),
  currency: z.string().optional().default("USDC"),
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
  gracePeriodDays: z.coerce.number().int().positive().max(30).optional(),
  metadata: z.record(z.any()).optional(),
});

export function registerSubscriptionRoutes(app: Express) {
  // Feature flag check middleware
  const checkFeatureEnabled = (req: any, res: any, next: any) => {
    if (!FEATURE_FLAGS.subscriptionsEnabled) {
      return res.status(503).json({ error: "Subscriptions feature is not enabled" });
    }
    next();
  };

  // Middleware that supports both session-based auth (dashboard) and API key auth (API)
  const requireAuthOrApiKey = async (req: Request, res: Response, next: NextFunction) => {
    // First check for session-based auth (dashboard)
    if (req.session?.merchantId) {
      try {
        const merchant = await storage.getMerchant(req.session.merchantId);
        if (merchant) {
          req.merchant = merchant;
          console.log("✅ Subscription route: Using session-based auth for merchant:", merchant.id);
          return next();
        }
      } catch (error) {
        console.error("Session auth error:", error);
      }
    }

    // Fall back to API key auth
    console.log("⚠️ Subscription route: No session found, falling back to API key auth");
    return requireApiKey(req, res, next);
  };

  // Create subscription
  app.post(
    "/api/subscriptions",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        // Parse metadata if it's a JSON string
        let metadata = req.body.metadata;
        if (typeof metadata === "string" && metadata.trim()) {
          try {
            metadata = JSON.parse(metadata);
          } catch (error) {
            return res.status(400).json({ error: "Invalid JSON in metadata field" });
          }
        }

        const result = createSubscriptionSchema.safeParse({
          ...req.body,
          metadata,
        });
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const subscription = await createSubscription({
          merchantId: req.merchant.id,
          customerEmail: result.data.customerEmail,
          customerName: result.data.customerName,
          amount: result.data.amount,
          currency: result.data.currency || "USDC",
          interval: result.data.interval || "monthly",
          gracePeriodDays: result.data.gracePeriodDays,
          metadata: result.data.metadata,
        });

        res.json(subscription);
      } catch (error) {
        console.error("Create subscription error:", error);
        res.status(500).json({ error: "Failed to create subscription" });
      }
    }
  );

  // Get subscriptions
  app.get(
    "/api/subscriptions",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const subscriptions = await getSubscriptions(req.merchant.id);
        res.json(subscriptions);
      } catch (error) {
        console.error("Get subscriptions error:", error);
        res.status(500).json({ error: "Failed to get subscriptions" });
      }
    }
  );

  // Pause subscription
  app.post(
    "/api/subscriptions/:id/pause",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const subscription = await pauseSubscription(req.params.id, req.merchant.id);
        res.json(subscription);
      } catch (error) {
        console.error("Pause subscription error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to pause subscription" });
      }
    }
  );

  // Resume subscription
  app.post(
    "/api/subscriptions/:id/resume",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const subscription = await resumeSubscription(req.params.id, req.merchant.id);
        res.json(subscription);
      } catch (error) {
        console.error("Resume subscription error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to resume subscription" });
      }
    }
  );

  // Cancel subscription
  app.post(
    "/api/subscriptions/:id/cancel",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const subscription = await cancelSubscription(req.params.id, req.merchant.id);
        res.json(subscription);
      } catch (error) {
        console.error("Cancel subscription error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to cancel subscription" });
      }
    }
  );

  // Public route: Get subscription checkout details (for customer-facing page)
  app.get(
    "/api/subscriptions/:id/checkout",
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        const subscription = await getSubscriptionCheckout(req.params.id);
        res.json(subscription);
      } catch (error) {
        console.error("Get subscription checkout error:", error);
        res.status(404).json({ error: error instanceof Error ? error.message : "Subscription not found" });
      }
    }
  );

  // Public route: Authorize subscription (customer signs mandate)
  app.post(
    "/api/subscriptions/:id/authorize",
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        const { customerWallet, signature, message } = req.body;
        
        if (!customerWallet || !signature || !message) {
          return res.status(400).json({ error: "Missing required fields: customerWallet, signature, message" });
        }

        const subscription = await authorizeSubscription(req.params.id, {
          customerWallet,
          signature,
          message,
        });
        
        res.json(subscription);
      } catch (error) {
        console.error("Authorize subscription error:", error);
        res.status(400).json({ error: error instanceof Error ? error.message : "Failed to authorize subscription" });
      }
    }
  );
}

