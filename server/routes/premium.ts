import { publicOrigin } from "../lib/publicOrigin.js";
/**
 * Premium Routes
 * Handles premium subscription management
 */

import type { Express, Request, Response } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { storage } from "../storage.js";
import { 
  getPremiumStatusForMerchant, 
  ensurePremiumUpToDate,
  activatePremium,
  cancelPremium,
} from "../services/premiumService.js";
import { createSubscription } from "../services/subscriptionService.js";
import { createPayment } from "../services/paymentService.js";
import { PREMIUM_PRICE, premiumIsTest } from "../services/premiumPayment.js";
import { getPlatformFeeWallet } from "../services/platformFeeService.js";

const createPremiumCheckoutSchema = z.object({
  currency: z.enum(["USDC", "EURC"]).default("USDC"),
});

export function registerPremiumRoutes(app: Express) {
  // Middleware that supports both session-based auth (dashboard) and API key auth (API)
  const requireAuthOrApiKey = async (req: Request, res: Response, next: any) => {
    // First check for session-based auth (dashboard)
    if (req.session?.merchantId) {
      try {
        const merchant = await storage.getMerchant(req.session.merchantId);
        if (merchant) {
          req.merchant = merchant;
          return next();
        }
      } catch (error) {
        console.error("Session auth error:", error);
      }
    }

    // Fall back to API key auth
    await requireApiKey(req, res, next);
  };

  // GET /api/premium/status
  app.get(
    "/api/premium/status",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const status = await ensurePremiumUpToDate(req.merchant.id);

        res.json({
          isPremium: status.isPremium,
          status: status.status,
          plan: status.plan,
          expiresAt: status.expiresAt?.toISOString() || null,
          currency: status.currency,
          startedAt: status.startedAt?.toISOString() || null,
          subscriptionId: status.subscriptionId,
        });
      } catch (error) {
        console.error("Get premium status error:", error);
        res.status(500).json({ error: "Failed to get premium status" });
      }
    }
  );

  // GET /api/premium/usage
  app.get(
    "/api/premium/usage",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const days = parseInt(req.query.days as string) || 30;
        const { getPremiumUsageStats } = await import("../services/premiumUsageService.js");
        const stats = await getPremiumUsageStats(req.merchant.id, days);

        res.json(stats);
      } catch (error) {
        console.error("Get premium usage error:", error);
        res.status(500).json({ error: "Failed to get premium usage" });
      }
    }
  );

  // POST /api/premium/create-checkout
  app.post(
    "/api/premium/create-checkout",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const result = createPremiumCheckoutSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const { currency } = result.data;

        // Get merchant wallet
        if (!req.merchant.walletAddress) {
          return res.status(400).json({ error: "Merchant wallet address not configured" });
        }

        // Get platform fee wallet (premium payments go to platform)
        const platformFeeWallet = await getPlatformFeeWallet();

        // Create premium subscription
        const subscription = await createSubscription({
          merchantId: req.merchant.id,
          customerEmail: req.merchant.userId ? (await storage.getUser(req.merchant.userId))?.email || "premium@pay.railor.xyz" : "premium@pay.railor.xyz",
          amount: PREMIUM_PRICE,
          currency,
          interval: "monthly",
          metadata: {
            type: "premium_subscription",
            ownerMerchantId: req.merchant.id,
          },
        });

        // Create payment for first billing (premium checkout)
        const payment = await createPayment({
          merchantId: req.merchant.id,
          amount: PREMIUM_PRICE,
          currency,
          settlementCurrency: currency,
          description: "Railor Pay Premium Subscription",
          customerEmail: subscription.customerEmail,
          merchantWallet: platformFeeWallet, // Premium payments go to platform
          isTest: premiumIsTest(),
          metadata: JSON.stringify({
            premiumSubscription: true,
            subscriptionId: subscription.id,
            checkoutMode: "premium",
          }),
        });

        // Generate checkout URL
        const baseUrl = publicOrigin();
        const checkoutUrl = `${baseUrl}/checkout/${payment.id}`;

        res.json({
          checkoutUrl,
          paymentId: payment.id,
          subscriptionId: subscription.id,
        });
      } catch (error) {
        console.error("Create premium checkout error:", error);
        res.status(500).json({ error: "Failed to create premium checkout" });
      }
    }
  );

  // POST /api/premium/cancel
  app.post(
    "/api/premium/cancel",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        await cancelPremium(req.merchant.id);

        res.json({ success: true });
      } catch (error) {
        console.error("Cancel premium error:", error);
        res.status(500).json({ error: "Failed to cancel premium" });
      }
    }
  );

  // POST /api/premium/pause
  app.post(
    "/api/premium/pause",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const premiumStatus = await getPremiumStatusForMerchant(req.merchant.id);
        if (!premiumStatus.subscriptionId) {
          return res.status(400).json({ error: "No subscription found" });
        }

        const { pauseSubscription } = await import("../services/subscriptionService.js");
        await pauseSubscription(premiumStatus.subscriptionId, req.merchant.id);

        // Sync premium status with subscription
        const { syncPremiumWithSubscription } = await import("../services/premiumService.js");
        await syncPremiumWithSubscription(req.merchant.id);

        res.json({ success: true });
      } catch (error) {
        console.error("Pause premium error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to pause premium" });
      }
    }
  );

  // POST /api/premium/resume
  app.post(
    "/api/premium/resume",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const premiumStatus = await getPremiumStatusForMerchant(req.merchant.id);
        if (!premiumStatus.subscriptionId) {
          return res.status(400).json({ error: "No subscription found" });
        }

        const { resumeSubscription } = await import("../services/subscriptionService.js");
        await resumeSubscription(premiumStatus.subscriptionId, req.merchant.id);

        // Sync premium status with subscription
        const { syncPremiumWithSubscription } = await import("../services/premiumService.js");
        await syncPremiumWithSubscription(req.merchant.id);

        res.json({ success: true });
      } catch (error) {
        console.error("Resume premium error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to resume premium" });
      }
    }
  );

  // POST /api/premium/usage (log usage)
  app.post(
    "/api/premium/usage",
    requireAuthOrApiKey,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const { featureType, metadata } = req.body;
        if (!featureType) {
          return res.status(400).json({ error: "featureType is required" });
        }

        const { logPremiumUsage } = await import("../services/premiumUsageService.js");
        await logPremiumUsage(req.merchant.id, featureType, metadata);

        res.json({ success: true });
      } catch (error) {
        console.error("Log premium usage error:", error);
        res.status(500).json({ error: "Failed to log premium usage" });
      }
    }
  );
}
