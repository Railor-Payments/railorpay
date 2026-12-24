/**
 * Refund Routes
 * Handles refund creation and retrieval
 */

import type { Express } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { createRefundIntent, completeRefund, getRefund, getRefundsByPayment } from "../services/refundService.js";
import { CheckoutError } from "../services/checkoutSpec.js";
import { storage } from "../storage.js";
import { getExplorerLink } from "../services/arcService.js";
import type { Request, Response, NextFunction } from "express";

// Refunds are started from the merchant dashboard (session cookie) as well as from servers (pay_ key).
async function merchantOrKey(req: Request, res: Response, next: NextFunction) {
  if (req.get("Authorization") || req.get("x-api-key")) return requireApiKey(req, res, next);
  const { userId, merchantId } = req.session ?? {};
  if (!userId || !merchantId) return res.status(401).json({ error: "Sign in or use a pay_ key." });
  const merchant = await storage.getMerchant(merchantId);
  if (!merchant || merchant.userId !== userId) return res.status(401).json({ error: "Sign in again." });
  req.merchant = merchant;
  next();
}

const createRefundSchema = z.object({
  paymentId: z.string().min(1, "Payment ID is required"),
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be positive"),
  currency: z.string().optional().default("USDC"),
  reason: z.string().optional(),
});

const completeRefundSchema = z.object({
  refundId: z.string().min(1, "Refund ID is required"),
  txHash: z.string().refine((val) => /^(?:0x[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88})$/.test(val), "Invalid transaction hash"),
});

/** Link to the network the payment used. */
async function refundLink(refund: { paymentId: string; txHash: string | null }) {
  const payment = refund.txHash ? await storage.getPayment(refund.paymentId) : undefined;
  return payment ? getExplorerLink(refund.txHash!, payment.isTest, payment.paymentChainId) : null;
}

export function registerRefundRoutes(app: Express) {
  // Create refund intent
  app.post("/api/payments/:id/refund", merchantOrKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const paid = await storage.getPayment(req.params.id);
      const result = createRefundSchema.safeParse({
        paymentId: req.params.id,
        currency: paid?.merchantId === req.merchant.id ? paid.currency : undefined,
        ...req.body,
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const refund = await createRefundIntent({
        paymentId: result.data.paymentId,
        merchantId: req.merchant.id,
        amount: result.data.amount,
        currency: result.data.currency,
        reason: result.data.reason,
      });

      res.json({
        id: refund.id,
        paymentId: refund.paymentId,
        amount: refund.amount,
        currency: refund.currency,
        status: refund.status,
        reason: refund.reason,
        createdAt: refund.createdAt,
        message: "Refund intent created. Initiate transaction from your wallet to complete.",
      });
    } catch (error) {
      console.error("Create refund error:", error);
      const message = error instanceof Error ? error.message : "Failed to create refund";
      res.status(400).json({ error: message });
    }
  });

  // Complete refund (after merchant initiates transaction)
  app.post("/api/refunds/:id/complete", merchantOrKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const result = completeRefundSchema.safeParse({
        refundId: req.params.id,
        ...req.body,
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const refund = await getRefund(result.data.refundId);
      if (!refund || refund.merchantId !== req.merchant.id) {
        return res.status(404).json({ error: "Refund not found" });
      }

      const completedRefund = await completeRefund(result.data.refundId, result.data.txHash);

      res.json({
        success: true,
        refund: {
          ...completedRefund,
          explorerLink: await refundLink(completedRefund),
        },
      });
    } catch (error) {
      if (error instanceof CheckoutError) return res.status(error.status).json({ error: error.message });
      console.error("Complete refund error:", error);
      const message = error instanceof Error ? error.message : "Failed to complete refund";
      res.status(400).json({ error: message });
    }
  });

  // Get refund by ID
  app.get("/api/refunds/:id", requireApiKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const refund = await getRefund(req.params.id);
      if (!refund || refund.merchantId !== req.merchant.id) {
        return res.status(404).json({ error: "Refund not found" });
      }

      res.json({
        ...refund,
        explorerLink: await refundLink(refund),
      });
    } catch (error) {
      console.error("Get refund error:", error);
      res.status(500).json({ error: "Failed to get refund" });
    }
  });

  // Get refunds for a payment
  app.get("/api/payments/:id/refunds", merchantOrKey, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const payment = await storage.getPayment(req.params.id);
      if (!payment || payment.merchantId !== req.merchant.id) {
        return res.status(404).json({ error: "Payment not found" });
      }

      const refunds = await getRefundsByPayment(req.params.id);

      res.json(
        refunds.map((refund) => ({
          ...refund,
          explorerLink: refund.txHash ? getExplorerLink(refund.txHash, payment.isTest, payment.paymentChainId) : null,
        }))
      );
    } catch (error) {
      console.error("Get refunds error:", error);
      res.status(500).json({ error: "Failed to get refunds" });
    }
  });
}

