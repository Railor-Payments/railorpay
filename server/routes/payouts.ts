/**
 * Payout Routes
 * Handles merchant payouts/withdrawals
 */

import type { Express, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { enforceTestLiveIsolation } from "../middleware/testLiveIsolation.js";
import {
  createPayout,
  completePayout,
  failPayout,
  getPayouts,
} from "../services/payoutService.js";
import { FEATURE_FLAGS } from "../config.js";
import { storage } from "../storage.js";
import { db } from "../db.js";
import { ledgerEntries } from "../../shared/schema.js";
import { eq, and, sql } from "drizzle-orm";
import { cache, cacheKeys } from "../lib/cache.js";

const createPayoutSchema = z.object({
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be positive"),
  currency: z.string().optional().default("USDC"),
  destinationWallet: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), "Invalid wallet address"),
  destinationChainId: z.coerce.number().int().optional(),
  metadata: z.record(z.any()).optional(),
});

const completePayoutSchema = z.object({
  txHash: z.string().refine((val) => /^0x[a-fA-F0-9]{64}$/.test(val), "Invalid transaction hash"),
});

const failPayoutSchema = z.object({
  reason: z.string().min(1, "Reason is required"),
});

export function registerPayoutRoutes(app: Express) {
  // Feature flag check middleware
  const checkFeatureEnabled = (req: any, res: any, next: any) => {
    if (!FEATURE_FLAGS.payoutsEnabled) {
      return res.status(503).json({ error: "Payouts feature is not enabled" });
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
          return next();
        }
      } catch (error) {
        console.error("Session auth error:", error);
      }
    }

    // Fall back to API key auth
    return requireApiKey(req, res, next);
  };

  // Create payout
  app.post(
    "/api/payouts",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const result = createPayoutSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const payout = await createPayout({
          merchantId: req.merchant.id,
          amount: result.data.amount,
          currency: result.data.currency || "USDC",
          destinationWallet: result.data.destinationWallet,
          destinationChainId: result.data.destinationChainId,
          metadata: result.data.metadata,
        });

        res.json(payout);
      } catch (error) {
        console.error("Create payout error:", error);
        res.status(400).json({ error: error instanceof Error ? error.message : "Failed to create payout" });
      }
    }
  );

  // Get payouts
  app.get(
    "/api/payouts",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const payouts = await getPayouts(req.merchant.id);
        res.json(payouts);
      } catch (error) {
        console.error("Get payouts error:", error);
        res.status(500).json({ error: "Failed to get payouts" });
      }
    }
  );

  // Complete payout (after transaction)
  app.post(
    "/api/payouts/:id/complete",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const result = completePayoutSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const payout = await completePayout(req.params.id, result.data.txHash, req.merchant.id);
        res.json(payout);
      } catch (error) {
        console.error("Complete payout error:", error);
        res.status(400).json({ error: error instanceof Error ? error.message : "Failed to complete payout" });
      }
    }
  );

  // Fail payout
  app.post(
    "/api/payouts/:id/fail",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    checkFeatureEnabled,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const result = failPayoutSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const payout = await failPayout(req.params.id, result.data.reason, req.merchant.id);
        res.json(payout);
      } catch (error) {
        console.error("Fail payout error:", error);
        res.status(400).json({ error: error instanceof Error ? error.message : "Failed to fail payout" });
      }
    }
  );

  // Get merchant fee earnings
  app.get(
    "/api/payouts/fee-earnings",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        // Check cache first (30 second TTL)
        const cacheKey = `fee-earnings:${req.merchant.id}`;
        const cached = cache.get<{ earningsByCurrency: Record<string, { total: string; entries: any[] }>; totalEntries: number }>(cacheKey);
        if (cached) {
          return res.json(cached);
        }

        // Optimized: Only fetch totals, not all entries (much faster)
        const result = await db
          .select({
            currency: ledgerEntries.currency,
            totalAmount: sql<string>`SUM(${ledgerEntries.amount})`.as("totalAmount"),
            totalEntries: sql<number>`COUNT(*)`.as("totalEntries"),
          })
          .from(ledgerEntries)
          .where(
            and(
              eq(ledgerEntries.merchantId, req.merchant.id),
              eq(ledgerEntries.entryType, "fee")
            )
          )
          .groupBy(ledgerEntries.currency);

        const earningsByCurrency: Record<string, { total: string; entries: any[] }> = {};
        let totalEntries = 0;
        
        result.forEach((row) => {
          earningsByCurrency[row.currency] = {
            total: row.totalAmount || "0",
            entries: [], // Empty array - entries not needed for dashboard totals
          };
          totalEntries += Number(row.totalEntries || 0);
        });

        const response = { earningsByCurrency, totalEntries };
        
        // Cache the response for 30 seconds
        cache.set(cacheKey, response, 30000);
        
        res.json(response);
      } catch (error) {
        console.error("Get fee earnings error:", error);
        res.status(500).json({ error: "Failed to get fee earnings" });
      }
    }
  );

  // Claim merchant fees (transfer to treasury balance)
  app.post(
    "/api/payouts/claim-fees",
    requireAuthOrApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const { currency = "USDC" } = req.body;

        // Get all unclaimed fee entries for this merchant and currency
        const feeEntries = await db
          .select()
          .from(ledgerEntries)
          .where(
            and(
              eq(ledgerEntries.merchantId, req.merchant.id),
              eq(ledgerEntries.entryType, "fee"),
              eq(ledgerEntries.currency, currency)
            )
          );

        if (feeEntries.length === 0) {
          return res.status(400).json({ error: "No fees to claim for this currency" });
        }

        // Calculate total fees to claim
        const totalFees = feeEntries.reduce((sum, entry) => {
          return sum + parseFloat(entry.amount);
        }, 0);

        // Update treasury balance
        const treasuryBalance = await storage.getTreasuryBalance(req.merchant.id, currency);
        if (treasuryBalance) {
          const newBalance = (parseFloat(treasuryBalance.balance) + totalFees).toString();
          await storage.updateTreasuryBalance(treasuryBalance.id, {
            balance: newBalance,
          });
        } else {
          // Create treasury balance if it doesn't exist
          await storage.createTreasuryBalance({
            merchantId: req.merchant.id,
            currency,
            balance: totalFees.toString(),
          });
        }

        // Delete the fee entries (they've been claimed)
        // Alternatively, we could mark them as claimed, but for simplicity, we'll delete them
        await db
          .delete(ledgerEntries)
          .where(
            and(
              eq(ledgerEntries.merchantId, req.merchant.id),
              eq(ledgerEntries.entryType, "fee"),
              eq(ledgerEntries.currency, currency)
            )
          );

        // Invalidate fee earnings cache
        cache.delete(cacheKeys.feeEarnings(req.merchant.id));

        res.json({
          success: true,
          claimedAmount: totalFees.toString(),
          currency,
          entriesClaimed: feeEntries.length,
        });
      } catch (error) {
        console.error("Claim fees error:", error);
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to claim fees" });
      }
    }
  );
}

