import { CheckoutError } from "../services/checkoutSpec.js";
import { publicOrigin } from "../lib/publicOrigin.js";
/**
 * Payment Routes
 * Handles payment lifecycle: create, confirm, fail, expire
 */

import type { Express } from "express";
import { z } from "zod";
import { requireApiKey, optionalApiKey } from "../middleware/apiKeyAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { enforceTestLiveIsolation } from "../middleware/testLiveIsolation.js";
import { createPayment, confirmPayment, failPayment, expirePayment } from "../services/paymentService.js";
import { storage } from "../storage.js";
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
});

const confirmPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  txHash: z.string().regex(/^(?:0x[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88})$/, "Invalid transaction hash"),
  platformFeeTxHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/, "Invalid processing-fee transaction hash").optional(),
  payerSignature: z.string().regex(/^0x[0-9a-fA-F]{130}$/, "Invalid payer signature").optional(),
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

        // Get merchant wallet - use provided, or merchant's walletAddress, or try to get from profile
        let merchantWallet = result.data.paymentChainId===101 || result.data.paymentChainId===103 ? result.data.solanaWallet : result.data.merchantWallet;
        if (!merchantWallet) {
          merchantWallet = req.merchant.walletAddress || undefined;
          
          // If still no wallet, try to get default wallet from merchant profile
          if (!merchantWallet && req.merchant.walletAddress) {
            try {
              const profile = await storage.getMerchantProfile(req.merchant.walletAddress);
              // For now, use merchant.walletAddress as default
              // In future, could use profile.defaultWallet if that field exists
              merchantWallet = req.merchant.walletAddress;
            } catch (error) {
              // Silently fail
            }
          }
        }

        if (!merchantWallet) {
          return res.status(400).json({ 
            error: "Merchant wallet address is required. Please set your wallet address in settings or provide merchantWallet in the request." 
          });
        }

        // Check merchant verification status (on-chain badge check)
        const { isMerchantVerified } = await import("../services/badgeService.js");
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
          expiresAt: payment.expiresAt,
          createdAt: payment.createdAt,
        });
      } catch (error) {
        if (error instanceof CheckoutError) return res.status(error.status).json({error:error.message});
      console.error("Create payment error:", error);
        res.status(500).json({ error: "Failed to create payment" });
      }
    }
  );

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
          const normalizedWallet = payment.merchantWallet.toLowerCase();
          merchantProfile = await storage.getMerchantProfile(normalizedWallet);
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

