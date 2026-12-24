import { receivingAddress } from "../services/receivingAddress.js";
import { CheckoutError } from "../services/checkoutSpec.js";
import { publicOrigin } from "../lib/publicOrigin.js";
/**
 * Payment Routes
 * Handles payment lifecycle: create, confirm, fail, expire
 */

import type { Express } from "express";
import { z } from "zod";
import { requireApiKey, optionalApiKey } from "../middleware/apiKeyAuth.js";
import { ProjectError, projectFor } from "../middleware/workspace.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { enforceTestLiveIsolation } from "../middleware/testLiveIsolation.js";
import { saveAttempt } from "../services/paymentAttempts.js";
import { createPayment, confirmPayment, failPayment, expirePayment } from "../services/paymentService.js";
import { storage } from "../storage.js";
import { and, desc, eq } from "drizzle-orm";
import { requireDb } from "../db.js";
import { payments } from "../../shared/schema.js";
import { getExplorerLink } from "../services/arcService.js";

const createPaymentSchema = z.object({
  amount: z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/, "Use a decimal amount with at most six fractional digits").refine(val => Number(val) > 0, "Amount must be positive"),
  currency: z.string().optional().default("USDC"),
  settlementCurrency: z.enum(["USDC", "EURC"]).optional(),
  paymentAsset: z.string().optional(),
  solanaWallet: z.string().min(32).max(44).optional(),
  paymentChainId: z.coerce.number().int().optional(),
  conversionPath: z.string().optional(),
  estimatedFees: z.string().optional(),
  description: z.string().optional(),
  customerEmail: z.string().email("Invalid email").optional().or(z.literal("").transform(() => undefined)),
  merchantWallet: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), "Invalid wallet address").optional(),
  expiresInMinutes: z.coerce.number().int().positive().optional(),
  isTest: z.boolean().optional(),
  gasSponsored: z.coerce.boolean().optional().default(false),
  merchantFeePercentage: z.coerce.number().min(0).max(100).optional(), // Merchant fee percentage (0-100)
  idempotencyKey: z.string().optional(), // Idempotency key for duplicate request prevention
  metadata: z.string().optional(), // JSON string for additional metadata (e.g., product images)
  projectId: z.string().max(64).nullable().optional(), // Project inside the business
});

// 65 bytes from ordinary wallets, longer from smart-contract wallets.
const payerSignature = z.string().max(16384).regex(/^0x(?:[0-9a-fA-F]{2}){65,}$/, "Invalid payer signature");
const evmHash = z.string().regex(/^0x[a-fA-F0-9]{64}$/, "Invalid transaction hash");
const attemptSchema = z.object({
  payerWallet: z.string().regex(/^(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/, "Invalid wallet address"),
  payerSignature: payerSignature.optional(),
  platformFeeTxHash: evmHash.optional(),
  txHash: z.string().regex(/^(?:0x[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88})$/, "Invalid transaction hash").optional(),
  customerEmail: z.string().email("Invalid email").optional(),
  droppedTxHash: evmHash.optional(),
});

const confirmPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  txHash: z.string().regex(/^(?:0x[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88})$/, "Invalid transaction hash"),
  platformFeeTxHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/, "Invalid processing-fee transaction hash").optional(),
  payerSignature: payerSignature.optional(),
  payerWallet: z.string().refine((val) => /^(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(val), "Invalid wallet address"),
  customerEmail: z.string().email("Invalid email").optional().or(z.literal("").transform(() => undefined)),
  customerName: z.string().max(256).optional(),
  sendCheckoutEmail: z.boolean().optional(),
});

const failPaymentSchema = z.object({
  reason: z.string().optional(),
});

export function registerPaymentRoutes(app: Express) {
  // Create payment
  app.post(
    "/api/payments/create",
    requireApiKey,
    enforceTestLiveIsolation,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.merchant) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const result = createPaymentSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const inferredIsTest=req.apiKeyMode==="test";
        if (result.data.isTest !== undefined && result.data.isTest !== inferredIsTest) {
          return res.status(400).json({error:"Choose an API key matching the requested payment mode."});
        }

        const solana = result.data.paymentChainId === 101 || result.data.paymentChainId === 103;
        const merchantWallet = solana ? result.data.solanaWallet : result.data.merchantWallet || await receivingAddress(req.merchant);

        if (!merchantWallet) {
          return res.status(400).json({ 
            error: "Merchant wallet address is required. Please set your wallet address in settings or provide merchantWallet in the request." 
          });
        }

        // Check merchant verification status (on-chain badge check)
        const { isMerchantVerified } = await import("../services/merchantVerification.js");
        const isVerified = await isMerchantVerified(req.merchant.id);
        
        // Get updated merchant status (may have been updated by isMerchantVerified)
        const updatedMerchant = await storage.getMerchant(req.merchant.id);
        const merchantStatus = updatedMerchant?.status || req.merchant.status || "demo";
        
        // Demo merchants can only create test payments (unless verified)
        if (!isVerified && merchantStatus !== "verified" && !inferredIsTest) {
          return res.status(403).json({ 
            error: "Demo merchants can only create test payments. Complete business verification to create live payments." 
          });
        }

        // Verified merchants can create both test and live payments
        // pending_verification merchants can create test payments only (same as demo)

        // Parse and merge metadata if provided
        let mergedMetadata = result.data.metadata;
        if (result.data.metadata) {
          try {
            const providedMetadata = JSON.parse(result.data.metadata);
            // Metadata will be merged in createPayment function
            mergedMetadata = JSON.stringify({custom:providedMetadata});
          } catch {
            // Invalid JSON, ignore
            mergedMetadata = undefined;
          }
        }

        const payment = await createPayment({
          merchantId: req.merchant.id,
          projectId: await projectFor(req, result.data.projectId),
          amount: result.data.amount,
          currency: result.data.currency || "USDC",
          settlementCurrency: result.data.settlementCurrency || result.data.currency,
          paymentAsset: result.data.paymentAsset || undefined, // Default to ARC USDC if not provided
          paymentChainId: result.data.paymentChainId, // Will be inferred if not provided
          conversionPath: result.data.conversionPath,
          estimatedFees: result.data.estimatedFees,
          description: result.data.description,
          customerEmail: result.data.customerEmail,
          merchantWallet: merchantWallet,
          expiresInMinutes: result.data.expiresInMinutes,
          isTest: inferredIsTest,
          gasSponsored: result.data.gasSponsored || false,
          merchantFeePercentage: result.data.merchantFeePercentage,
          idempotencyKey: result.data.idempotencyKey,
          metadata: mergedMetadata,
        });

        // Generate checkout URL
        const baseUrl = publicOrigin();
        const checkoutUrl = `${baseUrl}/checkout/${payment.id}`;

        res.json({
          id: payment.id,
          status: payment.status,
          checkout_url: checkoutUrl,
          amount: parseFloat(payment.amount),
          currency: payment.currency,
          merchantWallet: payment.merchantWallet,
          projectId: payment.projectId,
          expiresAt: payment.expiresAt,
          createdAt: payment.createdAt,
        });
      } catch (error) {
        if (error instanceof ProjectError) return res.status(error.status).json({ error: error.message });
        if (error instanceof CheckoutError) return res.status(error.status).json({error:error.message});
      console.error("Create payment error:", error);
        res.status(500).json({ error: "Failed to create payment" });
      }
    }
  );

  // List payments, newest first
  app.get("/api/payments", requireApiKey, rateLimit, async (req, res) => {
    const page = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).default(0),
      status: z.enum(["created", "pending", "confirmed", "failed", "refunded", "expired"]).optional(),
      projectId: z.string().max(64).optional(),
    }).safeParse(req.query);
    if (!page.success) return res.status(400).json({ error: "Invalid page or filter." });
    try {
      const { limit, offset, status, projectId } = page.data;
      const items = await requireDb().select({
        id: payments.id, amount: payments.amount, currency: payments.currency, status: payments.status,
        description: payments.description, customerEmail: payments.customerEmail, txHash: payments.txHash,
        platformFee: payments.platformFee, netMerchantAmount: payments.netMerchantAmount,
        projectId: payments.projectId, isTest: payments.isTest, expiresAt: payments.expiresAt, createdAt: payments.createdAt,
      }).from(payments).where(and(
        eq(payments.merchantId, req.merchant!.id),
        eq(payments.isTest, req.apiKeyMode === "test"),
        req.apiKeyProjectId ? eq(payments.projectId, req.apiKeyProjectId) : undefined,
        projectId ? eq(payments.projectId, projectId) : undefined,
        status ? eq(payments.status, status) : undefined,
      )).orderBy(desc(payments.createdAt), payments.id).limit(limit).offset(offset);
      res.json({ items });
    } catch (error) {
      console.error("List payments error:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "Failed to list payments" });
    }
  });

  // Get payment by ID
  app.get("/api/payments/:id", requireApiKey, enforceTestLiveIsolation, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const payment = await storage.getPayment(req.params.id);

      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }

      if (payment.merchantId !== req.merchant.id) {
        return res.status(403).json({ error: "Access denied" });
      }

      // Get merchant profile if merchantWallet is available
      let merchantProfile = null;
      if (payment.merchantWallet) {
        try {
          // Normalize wallet address to lowercase for lookup
          const identity = (await storage.getMerchant(payment.merchantId))?.walletAddress;
          if (identity) merchantProfile = await storage.getMerchantProfile(identity.toLowerCase());
        } catch (error) {
          // Silently fail if profile doesn't exist
          console.error("Error fetching merchant profile:", error);
        }
      }

      res.json({
        ...payment,
        explorerLink: payment.txHash ? getExplorerLink(payment.txHash, payment.isTest, payment.paymentChainId) : null,
        merchantProfile: merchantProfile ? {
          businessName: merchantProfile.businessName,
          logoUrl: merchantProfile.logoUrl,
          defaultGasSponsorship: merchantProfile.defaultGasSponsorship,
        } : null,
      });
    } catch (error) {
      console.error("Get payment error:", error);
      res.status(500).json({ error: "Failed to get payment" });
    }
  });

  // Public hosted checkout finalizes only after matching the on-chain transfers.
  // The checkout page reports each step, so a paid order completes even if the page closes.
  app.post("/api/payments/:id/attempt", rateLimit, async (req, res) => {
    const parsed = attemptSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    try {
      res.set("Cache-Control", "no-store").json(await saveAttempt(req.params.id, parsed.data));
    } catch (error) {
      if (error instanceof CheckoutError) return res.status(error.status).json({ error: error.message });
      console.error("Payment attempt error:", error instanceof Error ? error.message : error);
      res.status(503).json({ error: "Could not save this step." });
    }
  });

  app.post(["/api/payments/submit-tx", "/api/payments/confirm"], rateLimit, async (req, res) => {
    const parsed = confirmPaymentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
    const { paymentId, txHash, payerWallet, ...submission } = parsed.data;
    try {
      if (req.merchant) {
        const payment = await storage.getPayment(paymentId);
        if (!payment || payment.merchantId !== req.merchant.id) {
          return res.status(404).json({ error: "Payment not found." });
        }
      }
      const payment = await confirmPayment(paymentId, txHash, payerWallet, submission);
      res.json({ success: true, payment: { ...payment, explorerLink: getExplorerLink(txHash, payment.isTest, payment.paymentChainId) } });
    } catch (error) {
      if (error instanceof CheckoutError) return res.status(error.status).json({ error: error.message });
      console.error("Payment confirmation error:", error);
      res.status(500).json({ error: "Could not confirm the payment. Retry submission using the same transfers." });
    }
  });

  // Fail payment
  app.post("/api/payments/fail", requireApiKey, enforceTestLiveIsolation, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { paymentId, ...failData } = req.body;
      const result = failPaymentSchema.safeParse(failData);

      if (!paymentId) {
        return res.status(400).json({ error: "paymentId is required" });
      }

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0]?.message || "Invalid request data" });
      }

      const payment = await storage.getPayment(paymentId);
      if (!payment || payment.merchantId !== req.merchant.id) {
        return res.status(404).json({ error: "Payment not found" });
      }

      const updatedPayment = await failPayment(paymentId, result.data.reason);

      res.json({
        success: true,
        payment: updatedPayment,
      });
    } catch (error) {
      console.error("Fail payment error:", error);
      res.status(500).json({ error: "Failed to fail payment" });
    }
  });

  // Expire payment
  app.post("/api/payments/expire", requireApiKey, enforceTestLiveIsolation, rateLimit, async (req, res) => {
    try {
      if (!req.merchant) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { paymentId } = req.body;

      if (!paymentId) {
        return res.status(400).json({ error: "paymentId is required" });
      }

      const payment = await storage.getPayment(paymentId);
      if (!payment || payment.merchantId !== req.merchant.id) {
        return res.status(404).json({ error: "Payment not found" });
      }

      const updatedPayment = await expirePayment(paymentId);

      res.json({
        success: true,
        payment: updatedPayment,
      });
    } catch (error) {
      console.error("Expire payment error:", error);
      res.status(500).json({ error: "Failed to expire payment" });
    }
  });
}

