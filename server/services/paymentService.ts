import { solanaFee, solanaOwner, solanaReady, verifySolanaOrder } from "./solanaReceipt.js";
import { isSolana, acceptsSettlement } from "../../shared/settlement.js";
/**
 * Payment Service
 * Handles payment lifecycle: create, confirm, fail, expire
 */

import { db, requireDb } from "../db.js";
import { payments, paymentAuditLogs, paymentTransferClaims, ledgerEntries } from "../../shared/schema.js";
import { eq, and, lt, isNotNull, or, inArray, sql } from "drizzle-orm";
import { dispatchWebhook } from "./webhookService.js";
import { notifyPaymentOutcome } from "./merchantNotifications.js";
import { verifyTransaction, getExplorerLink, verifyCheckoutTransfers } from "./arcService.js";
import { recordPaymentProofOnChain } from "./contractService.js";
import { createHmac } from "crypto";
import { parseUnits } from "viem";
import { BLOCKED, isBlocked } from "./blockedMerchants.js";
import { paysForPremium } from "./premiumPayment.js";
import { signedByPayer } from "./payerSignature.js";
import { checkoutAuthorizationMessage, checkoutIntentMessage } from "../../shared/checkoutFee.js";
import { CheckoutError, checkoutNetwork, checkoutMetadata, getCheckoutSpec } from "./checkoutSpec.js";
import type { ExpectedTransfer } from "./checkoutReceipt.js";
import { cache, cacheKeys } from "../lib/cache.js";

type CreatedPayment = Omit<typeof payments.$inferSelect, "platformFee" | "platformFeeWallet" | "netMerchantAmount" | "gasSponsored">;

export interface CreatePaymentRequest {
  merchantId: string;
  amount: string;
  currency: string; // Payment asset (what user pays with)
  settlementCurrency: string; // Settlement currency (USDC or EURC on Arc)
  paymentAsset?: string; // Specific asset identifier (e.g., "USDC_ARC", "USDC_BASE", "ETH_BASE")
  paymentChainId?: number; // Chain ID where payment is made
  conversionPath?: string; // JSON string describing conversion path
  estimatedFees?: string; // Estimated network/gas fees
  description?: string;
  customerEmail?: string;
  merchantWallet: string;
  expiresInMinutes?: number;
  isTest?: boolean;
  gasSponsored?: boolean; // Gas sponsorship preference
  merchantFeePercentage?: number; // Merchant fee percentage (0-100)
  idempotencyKey?: string; // Idempotency key for duplicate request prevention
  metadata?: string; // JSON string for additional metadata (e.g., product images)
  projectId?: string | null; // Project inside the business, already checked by the caller
}

/**
 * Create a new payment (PaymentIntent)
 * Supports idempotency via idempotencyKey
 */
export async function createPayment(request: CreatePaymentRequest, again = false): Promise<CreatedPayment> {
  const dbInstance = requireDb();
  const test = request.isTest ?? true;
  const arc = checkoutNetwork(test);
  const chainId = request.paymentChainId ?? arc;
  if (!acceptsSettlement(chainId, test, request.currency, request.paymentAsset) ||
      (request.settlementCurrency && request.settlementCurrency !== request.currency)) {
    throw new CheckoutError(422, "Choose USDC on Base, Solana or Arc, or EURC on Arc. Convert other assets before payment.");
  }
  if (await isBlocked(request.merchantId, request.merchantWallet)) throw new CheckoutError(403, BLOCKED);
  const sol = isSolana(chainId);
  const feeAddress = sol ? solanaFee(test) : undefined;
  if (sol) {
    if (!solanaOwner(request.merchantWallet)) throw new CheckoutError(422,"Choose a Solana receiving wallet.");
    if (!solanaReady(test))
      throw new CheckoutError(503,"Solana checkout requires a configured RPC and processing wallet.");
    if (feeAddress === request.merchantWallet) throw new CheckoutError(422,"Choose a different receiving wallet.");
  }
  // Check for existing payment with same idempotency key
  if (request.idempotencyKey) {
    const existingPayment = await dbInstance
      .select({
        id: payments.id,
        merchantId: payments.merchantId,
        amount: payments.amount,
        currency: payments.currency,
        settlementCurrency: payments.settlementCurrency,
        paymentAsset: payments.paymentAsset,
        paymentChainId: payments.paymentChainId,
        conversionPath: payments.conversionPath,
        estimatedFees: payments.estimatedFees,
        status: payments.status,
        description: payments.description,
        customerEmail: payments.customerEmail,
        payerWallet: payments.payerWallet,
        merchantWallet: payments.merchantWallet,
        txHash: payments.txHash,
        settlementTime: payments.settlementTime,
        metadata: payments.metadata,
        idempotencyKey: payments.idempotencyKey,
        projectId: payments.projectId,
        isDemo: payments.isDemo,
        isTest: payments.isTest,
        expiresAt: payments.expiresAt,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .where(
        and(
          eq(payments.merchantId, request.merchantId),
          eq(payments.idempotencyKey, request.idempotencyKey)
        )
      )
      .limit(1);

    if (existingPayment.length > 0) {
      if ((existingPayment[0].paymentChainId ?? arc) !== chainId || existingPayment[0].currency !== request.currency || (sol && existingPayment[0].merchantWallet !== request.merchantWallet)) throw new CheckoutError(409, "Use a different idempotency key for this settlement route.");
      if (existingPayment[0].isTest !== (request.isTest ?? true)) {
        throw new CheckoutError(409, "Use a different idempotency key for this mode.");
      }
      if ((existingPayment[0].projectId ?? null) !== (request.projectId ?? null)) {
        throw new CheckoutError(409, "Use a different idempotency key for this project.");
      }
      return existingPayment[0];
    }
  }

  const expiresAt = request.expiresInMinutes
    ? new Date(Date.now() + request.expiresInMinutes * 60 * 1000)
    : new Date(Date.now() + 30 * 60 * 1000); // Default 30 minutes

  // Store gas sponsorship, merchant fee, and orchestration metadata
  // IMPORTANT: Preserve all existing metadata fields (e.g., productImages)
  let metadata = null;
  const metadataObj: Record<string, any> = {};

  // Parse existing metadata if provided
  if (request.metadata) {
    try {
      const existingMetadata = JSON.parse(request.metadata);
      // Use spread operator to preserve all existing fields including productImages and products
      Object.assign(metadataObj, existingMetadata);
      console.log('📦 Preserving existing metadata keys:', Object.keys(existingMetadata));
      if (existingMetadata.products) {
        console.log('✅ Products found in incoming metadata:', existingMetadata.products);
      }
      if (existingMetadata.productImages) {
        console.log('✅ Product images found in incoming metadata:', existingMetadata.productImages);
      }
    } catch (error) {
      console.error('❌ Error parsing metadata:', error);
      // Invalid JSON, ignore
    }
  }

  // Override with request values (these take precedence)
  if (request.gasSponsored !== undefined) {
    metadataObj.gasSponsored = request.gasSponsored;
  }
  if (request.merchantFeePercentage !== undefined) {
    metadataObj.merchantFeePercentage = request.merchantFeePercentage;
  }
  // Payment Orchestration metadata - only set if not already present
  if (!metadataObj.attemptedMethods) {
    metadataObj.attemptedMethods = [];
  }
  // Only set settlementPath if conversionPath is provided, otherwise preserve existing
  if (request.conversionPath) {
    metadataObj.settlementPath = request.conversionPath;
  } else if (!metadataObj.settlementPath) {
    metadataObj.settlementPath = "direct";
  }

  // Log what we're storing
  if (metadataObj.productImages) {
    console.log('✅ Product images preserved in metadata:', metadataObj.productImages);
  }
  if (metadataObj.products) {
    console.log('✅ Products preserved in metadata:', JSON.stringify(metadataObj.products, null, 2));
  }

  // Always include metadata if we have any keys, even if empty (to ensure products are stored)
  if (Object.keys(metadataObj).length > 0) {
    metadata = JSON.stringify(metadataObj);
    console.log('💾 [createPayment] Final metadata being stored (keys):', Object.keys(metadataObj));
    if (metadataObj.products) {
      console.log('✅ [createPayment] Products in final metadata:', JSON.stringify(metadataObj.products, null, 2));
    } else {
      console.log('⚠️ [createPayment] No products in final metadata object');
    }
  } else {
    console.log('⚠️ [createPayment] No metadata to store');
  }

  // Insert payment (without platform_fee columns that don't exist yet)
  // Use .returning() with only the ID to avoid selecting missing columns
  // One key always gives one id, so the database itself refuses a second payment.
  const secret = process.env.SESSION_SECRET;
  const digest = request.idempotencyKey && secret
    ? createHmac("sha256", secret).update(JSON.stringify(["payment", request.merchantId, request.idempotencyKey])).digest("hex") : null;
  const repeatId = digest && digest.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");
  const [inserted] = await dbInstance
    .insert(payments)
    .values({
      ...(repeatId ? { id: repeatId } : {}),
      merchantId: request.merchantId,
      amount: request.amount,
      currency: request.currency || "USDC",
      settlementCurrency: request.settlementCurrency || request.currency,
      paymentAsset: request.paymentAsset,
      paymentChainId: chainId,
      conversionPath: request.conversionPath,
      estimatedFees: request.estimatedFees,
      status: "created",
      description: request.description,
      customerEmail: request.customerEmail,
      merchantWallet: request.merchantWallet,
      platformFeeWallet: feeAddress,
      projectId: request.projectId ?? null,
      isDemo: false, // Real payments only - no demo mode
      isTest: request.isTest !== undefined ? request.isTest : true, // Default to test mode only if not provided
      expiresAt,
      metadata,
      idempotencyKey: request.idempotencyKey || null,
    })
    .onConflictDoNothing({ target: payments.id })
    .returning({ id: payments.id });

  // The same request arrived twice at once and the other one was first. Answer with its payment.
  if (!inserted && repeatId && !again) return createPayment(request, true);
  if (!inserted) {
    throw new Error("Failed to create payment");
  }

  // Get the inserted payment with explicit column selection to avoid platform_fee column
  const [payment] = await dbInstance
    .select({
      id: payments.id,
      merchantId: payments.merchantId,
      amount: payments.amount,
      currency: payments.currency,
      settlementCurrency: payments.settlementCurrency,
      paymentAsset: payments.paymentAsset,
      paymentChainId: payments.paymentChainId,
      conversionPath: payments.conversionPath,
      estimatedFees: payments.estimatedFees,
      status: payments.status,
      description: payments.description,
      customerEmail: payments.customerEmail,
      payerWallet: payments.payerWallet,
      merchantWallet: payments.merchantWallet,
      txHash: payments.txHash,
      settlementTime: payments.settlementTime,
      metadata: payments.metadata,
      idempotencyKey: payments.idempotencyKey,
      projectId: payments.projectId,
      isDemo: payments.isDemo,
      isTest: payments.isTest,
      expiresAt: payments.expiresAt,
      createdAt: payments.createdAt,
      updatedAt: payments.updatedAt,
    })
    .from(payments)
    .where(eq(payments.id, inserted.id))
    .limit(1);

  // Create audit log
  await dbInstance.insert(paymentAuditLogs).values({
    paymentId: payment.id,
    merchantId: payment.merchantId,
    action: "created",
    fromStatus: null,
    toStatus: "created",
    metadata: JSON.stringify({ idempotencyKey: request.idempotencyKey }),
  }).catch(console.error);

  // Dispatch webhooks (non-blocking)
  // PaymentIntent events (new)
  dispatchWebhook(request.merchantId, "payment.intent.created", {
    type: "payment.intent.created",
    data: {
      id: payment.id,
      amount: payment.amount,
      currency: payment.currency,
      settlementCurrency: payment.settlementCurrency,
      status: payment.status,
      merchantWallet: payment.merchantWallet,
      expiresAt: payment.expiresAt,
      idempotencyKey: payment.idempotencyKey,
    },
  }).catch(console.error);

  // Legacy event (backward compatibility)
  dispatchWebhook(request.merchantId, "payment.created", {
    type: "payment.created",
    data: {
      id: payment.id,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      merchantWallet: payment.merchantWallet,
      expiresAt: payment.expiresAt,
    },
  }).catch(console.error);

  return payment;
}

/**
 * Confirm a payment (called when transaction is verified)
 */
export async function confirmPayment(
  paymentId: string,
  txHash: string,
  payerWallet: string,
  submission: { platformFeeTxHash?: string; payerSignature?: string; customerEmail?: string; customerName?: string; sendCheckoutEmail?: boolean } = {},
) {

  const dbInstance = requireDb();
  const [payment] = await dbInstance
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId));

  if (!payment) {
    throw new CheckoutError(404, "Payment not found.");
  }

  const sol = isSolana(payment.paymentChainId);
  if (sol) {
    if (!solanaOwner(payerWallet) || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(txHash)) throw new CheckoutError(422,"Invalid Solana transaction.");
  } else {
    if (!/^0x[a-f0-9]{64}$/i.test(txHash) || !/^0x[a-f0-9]{40}$/i.test(payerWallet)) throw new CheckoutError(422,"Invalid EVM transaction.");
    txHash = txHash.toLowerCase();
    payerWallet = payerWallet.toLowerCase();
  }
  const canonical = (value?:string|null) => sol ? value : value?.toLowerCase();
  if (payment.status === "confirmed" && canonical(payment.txHash) === txHash) return payment;
  if (payment.status !== "pending" && payment.status !== "created" && payment.status !== "expired") {
    throw new CheckoutError(409, "This payment is no longer open.");
  }
  if (payment.txHash && canonical(payment.txHash) !== txHash) {
    throw new CheckoutError(409, "This payment already has a different transaction.");
  }
  const spec = await getCheckoutSpec(payment);
  const fee = spec.platformFeeInfo;
  const transfers: ExpectedTransfer[] = [{
    hash: txHash,
    token: spec.tokenAddress,
    payer: payerWallet,
    recipient: spec.merchantWallet,
    amount: parseUnits(fee.netMerchantAmount, 6),
  }];
  if (!sol && fee.wallet) {
    const feeHash = submission.platformFeeTxHash?.toLowerCase();
    if (!feeHash || feeHash === txHash) {
      throw new CheckoutError(422, "A separate processing-fee transaction is required.");
    }
    transfers.push({ hash: feeHash, token: spec.tokenAddress, payer: payerWallet, recipient: fee.wallet, amount: parseUnits(fee.feeAmount, 6) });
  }

  const authorized = sol || submission.payerSignature && await signedByPayer(spec.chainId, payerWallet, [
    checkoutIntentMessage(paymentId, spec.chainId, payerWallet),
    checkoutAuthorizationMessage(paymentId, spec.chainId, txHash, transfers[1]?.hash),
  ], submission.payerSignature);
  if (!authorized) throw new CheckoutError(422, "The payer must authorize these transfers for this checkout.");

  const verification = await (sol ? verifySolanaOrder({
    test:payment.isTest,id:payment.id,payer:payerWallet,signature:txHash,merchant:spec.merchantWallet,
    net:transfers[0].amount,feeWallet:fee.wallet,fee:parseUnits(fee.feeAmount,6)
  }) : verifyCheckoutTransfers(spec.chainId, transfers)).catch(() => {
    throw new CheckoutError(503, "The network could not verify these transfers. Try submission again.");
  });
  const timestamps = verification.flatMap(result => result.state === "verified" ? [result.timestamp] : []);
  if (verification.some(result => result.state === "invalid") || timestamps.some(timestamp =>
    timestamp.getTime() < Math.floor(payment.createdAt.getTime() / 1000) * 1000 ||
    Boolean(payment.expiresAt && timestamp > payment.expiresAt)
  )) {
    throw new CheckoutError(422, "A transfer does not match this checkout's token, wallets, amount, or payment window.");
  }
  if (timestamps.length !== transfers.length) {
    throw new CheckoutError(425, "The network has not confirmed all required transfers yet.");
  }

  const blockTimestamp = new Date(Math.max(...timestamps.map(timestamp => timestamp.getTime())));
  const settlementTime = Math.max(0, Math.floor((blockTimestamp.getTime() - payment.createdAt.getTime()) / 1000));
  const metadata = checkoutMetadata(payment.metadata);
  if (submission.customerName) metadata.customerName = submission.customerName;
  if (submission.sendCheckoutEmail !== undefined) metadata.sendCheckoutEmail = submission.sendCheckoutEmail;

  const outcome = await dbInstance.transaction(async tx => {
    const [current] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (current?.status === "confirmed" && canonical(current.txHash) === txHash) {
      return { payment: current, changed: false };
    }
    if (!current || (current.status !== "pending" && current.status !== "created" && current.status !== "expired") ||
        (current.txHash && canonical(current.txHash) !== txHash)) {
      throw new CheckoutError(409, "This payment is no longer open for these transfers.");
    }

    const hashes = transfers.map(transfer => transfer.hash).sort();
    const [previous] = await tx.select({ id: payments.id }).from(payments).where(and(
      sol ? inArray(payments.txHash,hashes) : inArray(sql<string>`lower(${payments.txHash})`, hashes),
      inArray(payments.status, ["confirmed", "refunded"]),
    )).limit(1);
    if (previous) throw new CheckoutError(409, "A transfer was already used for another payment.");

    const claimed = await tx.insert(paymentTransferClaims)
      .values(hashes.map(hash => ({ txHash: hash, paymentId })))
      .onConflictDoNothing()
      .returning({ txHash: paymentTransferClaims.txHash });
    if (claimed.length !== hashes.length) {
      throw new CheckoutError(409, "A transfer was already used for another payment.");
    }

    const [updated] = await tx.update(payments).set({
      status: "confirmed",
      txHash,
      payerWallet,
      settlementTime,
      customerEmail: submission.customerEmail || payment.customerEmail,
      metadata: JSON.stringify(metadata),
      platformFee: fee.feeAmount,
      netMerchantAmount: fee.netMerchantAmount,
      platformFeeWallet: fee.wallet,
      updatedAt: blockTimestamp,
    }).where(eq(payments.id, paymentId)).returning();
    return { payment: updated, changed: true };
  });
  if (!outcome.changed) return outcome.payment;
  const updatedPayment = outcome.payment;
  const oldStatus = payment.status;

  // Create audit log for status change
  if (updatedPayment) {
    await dbInstance.insert(paymentAuditLogs).values({
      paymentId: updatedPayment.id,
      merchantId: updatedPayment.merchantId,
      action: "status_changed",
      fromStatus: oldStatus,
      toStatus: "confirmed",
      metadata: JSON.stringify({ txHash, payerWallet, settlementTime }),
    }).catch(console.error);
  }

  // Calculate and store merchant fee earnings if merchantFeePercentage is set
  if (updatedPayment) {
    try {
      let merchantFeePercentage: number | undefined;
      if (updatedPayment.metadata) {
        try {
          const metadata = JSON.parse(updatedPayment.metadata);
          merchantFeePercentage = metadata.merchantFeePercentage;
        } catch {
          // Invalid JSON, ignore
        }
      }

      // Calculate merchant fee and create ledger entry
      if (merchantFeePercentage !== undefined && merchantFeePercentage > 0) {
        const paymentAmount = parseFloat(updatedPayment.amount);
        const merchantFeeAmount = (paymentAmount * merchantFeePercentage) / 100;

        // Create ledger entry for merchant fee earnings
        await dbInstance.insert(ledgerEntries).values({
          merchantId: updatedPayment.merchantId,
          paymentId: updatedPayment.id,
          entryType: "fee",
          amount: merchantFeeAmount.toFixed(6),
          currency: updatedPayment.settlementCurrency || updatedPayment.currency || "USDC",
          description: `Merchant fee (${merchantFeePercentage}%) for payment ${updatedPayment.id.slice(0, 8)}...`,
          metadata: JSON.stringify({
            merchantFeePercentage,
            paymentAmount: updatedPayment.amount,
            feeAmount: merchantFeeAmount
          }),
        }).then(() => {
          // Invalidate fee earnings cache when new fee is created
          cache.delete(cacheKeys.feeEarnings(updatedPayment.merchantId));
        }).catch((error) => {
          console.error("Failed to create merchant fee ledger entry:", error);
          // Don't throw - ledger entry creation should not block payment confirmation
        });
      }
    } catch (error) {
      console.error("Failed to process merchant fee:", error);
      // Don't throw - fee processing should not block payment confirmation
    }
  }

  // Update treasury balance when payment is confirmed
  // Use net merchant amount (after platform fee) instead of gross amount
  if (updatedPayment) {
    try {
      const { storage } = await import("../storage.js");
      const netAmount = updatedPayment.netMerchantAmount || updatedPayment.amount;
      const treasuryBalance = await storage.getTreasuryBalance(
        updatedPayment.merchantId,
        updatedPayment.settlementCurrency || updatedPayment.currency
      );

      if (treasuryBalance) {
        const newBalance = (
          parseFloat(treasuryBalance.balance) + parseFloat(netAmount)
        ).toString();
        await storage.updateTreasuryBalance(treasuryBalance.id, {
          balance: newBalance,
        });
      } else {
        // Create treasury balance if it doesn't exist
        await storage.createTreasuryBalance({
          merchantId: updatedPayment.merchantId,
          currency: updatedPayment.settlementCurrency || updatedPayment.currency,
          balance: netAmount,
        });
      }
    } catch (error) {
      console.error("Failed to update treasury balance:", error);
      // Don't throw - balance update should not block payment confirmation
    }

    // Auto-create invoice from payment if customerEmail is provided
    if (updatedPayment.customerEmail) {
      try {
        const { storage } = await import("../storage.js");
        // Check if invoice already exists for this payment
        const existingInvoices = await storage.getInvoices(updatedPayment.merchantId);
        const existingInvoice = existingInvoices.find(inv => inv.paymentId === updatedPayment.id);

        if (existingInvoice && existingInvoice.status !== "paid") {
          // A checkout opened from an invoice settles that invoice.
          await storage.updateInvoice(existingInvoice.id, { status: "paid" });
        } else if (!existingInvoice) {
          // Generate invoice number
          const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}-${updatedPayment.id.slice(0, 8).toUpperCase()}`;

          // Create invoice from payment
          await storage.createInvoice({
            merchantId: updatedPayment.merchantId,
            paymentId: updatedPayment.id,
            invoiceNumber,
            amount: updatedPayment.amount,
            currency: updatedPayment.currency,
            customerEmail: updatedPayment.customerEmail,
            customerName: null, // Can be extracted from metadata if available
            description: updatedPayment.description || `Payment for ${updatedPayment.amount} ${updatedPayment.currency}`,
            status: "paid", // Mark as paid since payment is confirmed
          });
        }
      } catch (error) {
        console.error("Failed to auto-create invoice from payment:", error);
        // Don't throw - invoice creation should not block payment confirmation
      }
    }
  }

  // Dispatch webhooks
  if (updatedPayment) {
    const webhookPayload = {
      type: "payment.intent.completed",
      data: {
        id: updatedPayment.id,
        amount: updatedPayment.amount,
        currency: updatedPayment.currency,
        settlementCurrency: updatedPayment.settlementCurrency,
        status: "confirmed",
        txHash,
        payerWallet,
        explorerLink: getExplorerLink(txHash, payment.isTest, payment.paymentChainId),
        settlementTime,
      },
    };

    // PaymentIntent events (new)
    await Promise.all([
      dispatchWebhook(payment.merchantId, "payment.intent.completed", webhookPayload),
      // Legacy events (backward compatibility)
      dispatchWebhook(payment.merchantId, "payment.succeeded", {
        ...webhookPayload,
        type: "payment.succeeded",
      }),
      dispatchWebhook(payment.merchantId, "payment.confirmed", {
        ...webhookPayload,
        type: "payment.confirmed",
      }),
    ]);

    void notifyPaymentOutcome("confirmed", {
      merchantId: payment.merchantId,
      id: updatedPayment.id,
      amount: updatedPayment.amount,
      currency: updatedPayment.currency,
      isTest: payment.isTest,
    });

    // Record payment proof on-chain (non-blocking)
    recordPaymentProofOnChain(updatedPayment).catch((error) => {
      console.error("Failed to record payment proof on-chain:", error);
      // Don't throw - proof recording should not block payment confirmation
    });

    // Apply fees and splits (non-blocking, ledger-based)
    const { applyFeesAndSplits } = await import("./feeSplitService.js");
    applyFeesAndSplits(updatedPayment.id).catch((error) => {
      console.error("Failed to apply fees and splits:", error);
      // Don't throw - fee/split application should not block payment confirmation
    });

    // Handle premium subscription activation/renewal (non-blocking)
    try {
      const metadata = updatedPayment.metadata ? JSON.parse(updatedPayment.metadata) : null;
      console.log(`[Premium] 🔍 Checking payment ${updatedPayment.id} for premium activation:`, {
        hasPremiumSubscription: !!metadata?.premiumSubscription,
        subscriptionId: metadata?.subscriptionId || 'none',
        merchantId: updatedPayment.merchantId,
      });

      if (metadata?.premiumSubscription && metadata?.subscriptionId && await paysForPremium(updatedPayment)) {
        console.log(`[Premium] ✅ Premium payment detected! Starting activation for merchant ${updatedPayment.merchantId}`);

        const { activatePremium, extendPremiumExpiry, getPremiumStatusForMerchant } = await import("./premiumService.js");
        const { db } = await import("../db.js");
        const { subscriptions } = await import("../../shared/schema.js");

        // Get subscription to check if it's a renewal or first payment
        console.log(`[Premium] 🔍 Looking up subscription ${metadata.subscriptionId}...`);
        const [subscription] = await db
          .select()
          .from(subscriptions)
          .where(and(eq(subscriptions.id, metadata.subscriptionId), eq(subscriptions.merchantId, updatedPayment.merchantId)))
          .limit(1);

        if (subscription) {
          console.log(`[Premium] ✅ Subscription found:`, {
            id: subscription.id,
            merchantId: subscription.merchantId,
            status: subscription.status,
          });

          const currentPremium = await getPremiumStatusForMerchant(updatedPayment.merchantId);
          console.log(`[Premium] 📊 Current premium status:`, currentPremium);

          const now = new Date();
          const expiresAt = new Date(now);
          expiresAt.setMonth(expiresAt.getMonth() + 1); // 30 days from now

          if (currentPremium.isPremium && currentPremium.status === "active") {
            // Renewal: extend expiry
            console.log(`[Premium] 🔄 Extending premium expiry for merchant ${updatedPayment.merchantId} to ${expiresAt.toISOString()}`);
            await extendPremiumExpiry(updatedPayment.merchantId, expiresAt, txHash);
            console.log(`[Premium] ✅ Premium extended successfully!`);
          } else {
            // First payment: activate premium
            console.log(`[Premium] 🚀 Activating NEW premium for merchant ${updatedPayment.merchantId}...`);
            await activatePremium(updatedPayment.merchantId, {
              subscriptionId: subscription.id,
              currency: updatedPayment.currency as "USDC" | "EURC",
              expiresAt,
              customerEmail: updatedPayment.customerEmail || undefined,
              paymentLinkId: metadata.paymentLinkId,
              txHash,
            });
            console.log(`[Premium] ✅ Premium activated successfully until ${expiresAt.toISOString()}!`);
          }

          // Verify activation was successful
          const verifyPremium = await getPremiumStatusForMerchant(updatedPayment.merchantId);
          console.log(`[Premium] ✅ Verification - Final premium status:`, verifyPremium);
        } else {
          console.error(`[Premium] ❌ Subscription ${metadata.subscriptionId} NOT FOUND in database!`);
        }
      }

    } catch (error) {
      console.error(`[Premium] ⚠️ Failed to handle premium subscription for payment ${updatedPayment.id}, merchant ${updatedPayment.merchantId}:`, error);
      // Don't throw - premium activation should not block payment confirmation
    }

    // Send email notifications (non-blocking) - only if opted in
    if (updatedPayment.customerEmail) {
      // Check if email is opted in via metadata
      let sendEmail = false;
      try {
        if (updatedPayment.metadata) {
          const metadata = JSON.parse(updatedPayment.metadata);
          sendEmail = metadata.sendCheckoutEmail === true || metadata.sendPaymentEmail === true;
          console.log(`[Payment] 📧 Email check for payment ${updatedPayment.id}:`, {
            hasMetadata: !!updatedPayment.metadata,
            sendCheckoutEmail: metadata.sendCheckoutEmail,
            sendPaymentEmail: metadata.sendPaymentEmail,
            willSend: sendEmail,
          });
        } else {
          console.log(`[Payment] 📧 No metadata found for payment ${updatedPayment.id}, email will not be sent`);
        }
      } catch (error) {
        console.error(`[Payment] ❌ Failed to parse metadata for payment ${updatedPayment.id}:`, error);
        // Invalid metadata, skip email
      }

      if (sendEmail) {
        console.log(`[Payment] ✅ Email flag is true, attempting to send email for payment ${updatedPayment.id}`);
        const { sendPaymentSuccessEmail } = await import("./emailService.js");
        sendPaymentSuccessEmail(updatedPayment.merchantId, {
          id: updatedPayment.id,
          amount: updatedPayment.amount,
          currency: updatedPayment.currency,
          customerEmail: updatedPayment.customerEmail,
          txHash,
          description: updatedPayment.description || undefined,
          sendEmail: true, // Explicitly pass opt-in flag
        }).catch((error) => {
          console.error("[Payment] ❌ Failed to send payment success email:", error);
          // Don't throw - email failures should not affect payment flow
        });
      } else {
        console.log(`[Payment] ⏭️  Email not sent for payment ${updatedPayment.id} - sendEmail flag is false or missing`);
      }
    } else {
      console.log(`[Payment] ⏭️  Email not sent for payment ${updatedPayment.id} - no customer email`);
    }
  }

  return updatedPayment;
}

/**
 * Mark payment as failed
 */
export async function failPayment(paymentId: string, reason?: string) {
  const dbInstance = requireDb();
  const [payment] = await dbInstance
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId));

  if (!payment) throw new CheckoutError(404, "Payment not found.");
  const oldStatus = payment.status;
  if (oldStatus !== "created" && oldStatus !== "pending") return payment;

  const metadata = checkoutMetadata(payment.metadata);
  metadata.failureReason = reason || "Payment failed";
  const [updatedPayment] = await dbInstance.update(payments).set({
    status: "failed",
    updatedAt: new Date(),
    metadata: JSON.stringify(metadata),
  }).where(and(eq(payments.id, paymentId), eq(payments.status, oldStatus))).returning();

  // Create audit log
  if (updatedPayment) {
    await dbInstance.insert(paymentAuditLogs).values({
      paymentId: updatedPayment.id,
      merchantId: updatedPayment.merchantId,
      action: "status_changed",
      fromStatus: oldStatus,
      toStatus: "failed",
      metadata: JSON.stringify({ reason }),
    }).catch(console.error);

    // Dispatch webhooks
    await Promise.all([
      // PaymentIntent event (new)
      dispatchWebhook(payment.merchantId, "payment.intent.failed", {
        type: "payment.intent.failed",
        data: {
          id: updatedPayment.id,
          amount: updatedPayment.amount,
          currency: updatedPayment.currency,
          status: "failed",
          reason,
        },
      }),
      // Legacy event (backward compatibility)
      dispatchWebhook(payment.merchantId, "payment.failed", {
        type: "payment.failed",
        data: {
          id: updatedPayment.id,
          amount: updatedPayment.amount,
          currency: updatedPayment.currency,
          status: "failed",
          reason,
        },
      }),
    ]);

    void notifyPaymentOutcome("failed", {
      merchantId: payment.merchantId,
      id: updatedPayment.id,
      amount: updatedPayment.amount,
      currency: updatedPayment.currency,
      isTest: payment.isTest,
      reason,
    });

    // Send email notification to merchant (non-blocking)
    const { sendPaymentFailedEmail } = await import("./emailService.js");
    sendPaymentFailedEmail(payment.merchantId, {
      id: updatedPayment.id,
      amount: updatedPayment.amount,
      currency: updatedPayment.currency,
      reason,
    }).catch((error: unknown) => {
      console.error("Failed to send payment failed email:", error);
    });
  }

  return updatedPayment;
}

/**
 * Expire a payment
 */
export async function expirePayment(paymentId: string) {
  const dbInstance = requireDb();
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId));

  if (!payment) {
    throw new Error("Payment not found");
  }

  const oldStatus = payment.status;
  if (oldStatus !== "created" && oldStatus !== "pending") return payment;

  const metadata = checkoutMetadata(payment.metadata);
  metadata.failureReason = "Payment expired before checkout was confirmed.";
  const [updatedPayment] = await dbInstance.update(payments).set({
    status: "expired",
    updatedAt: new Date(),
    metadata: JSON.stringify(metadata),
  }).where(and(eq(payments.id, paymentId), eq(payments.status, oldStatus))).returning();

  // Create audit log
  if (updatedPayment) {
    await dbInstance.insert(paymentAuditLogs).values({
      paymentId: updatedPayment.id,
      merchantId: updatedPayment.merchantId,
      action: "status_changed",
      fromStatus: oldStatus,
      toStatus: "expired",
      metadata: JSON.stringify({ reason: "expired" }),
    }).catch(console.error);
  }

  return updatedPayment;
}

/**
 * Check if an error is a database connection error
 */
function isConnectionError(error: any): boolean {
  if (!error) return false;
  const message = error.message?.toLowerCase() || "";
  const code = error.code?.toLowerCase() || "";

  return (
    message.includes("connection terminated") ||
    message.includes("connection closed") ||
    message.includes("connection refused") ||
    message.includes("connection reset") ||
    message.includes("econnreset") ||
    message.includes("econnrefused") ||
    message.includes("etimedout") ||
    message.includes("enotfound") ||
    message.includes("getaddrinfo") ||
    code === "econnreset" ||
    code === "econnrefused" ||
    code === "etimedout" ||
    code === "enotfound" ||
    code === "57p01" || // PostgreSQL: terminating connection due to administrator command
    code === "57p02" || // PostgreSQL: terminating connection due to crash
    code === "57p03" || // PostgreSQL: terminating connection due to idle timeout
    code === "08003" || // PostgreSQL: connection does not exist
    code === "08006"    // PostgreSQL: connection failure
  );
}

/**
 * Retry a database operation with exponential backoff
 */
async function retryDbOperation<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
  initialDelay = 1000
): Promise<T> {
  let lastError: any;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (!isConnectionError(error) || attempt === maxRetries - 1) {
        throw error;
      }

      // Exponential backoff: 1s, 2s, 4s
      const delay = initialDelay * Math.pow(2, attempt);
      console.warn(`Database connection error (attempt ${attempt + 1}/${maxRetries}), retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

/** Close checkouts whose time is up. */
export async function expireDuePayments(limit = 200): Promise<number> {
  const due = await requireDb().select({ id: payments.id }).from(payments)
    .where(and(inArray(payments.status, ["created", "pending"]), lt(payments.expiresAt, new Date()))).limit(limit);
  for (const { id } of due) await expirePayment(id);
  return due.length;
}

/**
 * Background service: Check pending payments and verify transactions
 */
export async function checkPendingPayments() {
  const dbInstance = requireDb();
  try {
    // Get all pending payments with txHash (skip demo payments)
    // Explicitly select columns to avoid issues with missing platform_fee column
    const allPendingPayments = await retryDbOperation(() =>
      dbInstance
        .select({
          id: payments.id,
          merchantId: payments.merchantId,
          amount: payments.amount,
          currency: payments.currency,
          settlementCurrency: payments.settlementCurrency,
          paymentAsset: payments.paymentAsset,
          paymentChainId: payments.paymentChainId,
          conversionPath: payments.conversionPath,
          estimatedFees: payments.estimatedFees,
          status: payments.status,
          description: payments.description,
          customerEmail: payments.customerEmail,
          payerWallet: payments.payerWallet,
          merchantWallet: payments.merchantWallet,
          txHash: payments.txHash,
          settlementTime: payments.settlementTime,
          metadata: payments.metadata,
          idempotencyKey: payments.idempotencyKey,
          projectId: payments.projectId,
          isDemo: payments.isDemo,
          isTest: payments.isTest,
          expiresAt: payments.expiresAt,
          createdAt: payments.createdAt,
          updatedAt: payments.updatedAt,
        })
        .from(payments)
        .where(eq(payments.status, "pending"))
    );

    const pendingPayments = allPendingPayments.filter((p) => p.txHash && !p.isDemo);

    const paymentsToCheck = pendingPayments;

    for (const payment of paymentsToCheck) {
      if (!payment.txHash || isSolana(payment.paymentChainId) || payment.paymentChainId===8453 || payment.paymentChainId===84532) continue;

      try {
        const txStatus = await verifyTransaction(payment.txHash);

        if (txStatus.confirmed) {
          await confirmPayment(
            payment.id,
            payment.txHash,
            payment.payerWallet || ""
          );
        } else if (txStatus.failed) {
          await failPayment(payment.id, txStatus.error);
        }
        // If still pending, leave it for next check
      } catch (error) {
        console.error(`Error checking payment ${payment.id}:`, error);
      }
    }

    await retryDbOperation(() => expireDuePayments());
  } catch (error) {
    // Only log if it's not a connection error (connection errors are expected and will retry)
    if (!isConnectionError(error)) {
      console.error("Error in payment checker:", error);
    } else {
      console.warn("Database connection error in payment checker, will retry on next interval");
    }
  }
}

/**
 * Start background payment checker (runs every 10 seconds)
 * NOTE: This is now handled by txWatcher service for better polling
 */
export function startPaymentChecker() {
  // Legacy function - kept for compatibility
  // Actual transaction watching is handled by txWatcher service
  setInterval(() => {
    checkPendingPayments().catch(console.error);
  }, 10000); // 10 seconds

  console.log("Payment checker started (runs every 10s)");
}

