/**
 * Proof Service
 * Handles invoice payment proof generation and recording
 */

import { createHash } from "crypto";
import { storage } from "../storage.js";
import type { Payment } from "../../shared/schema.js";

/**
 * Generate invoice hash: keccak256(invoiceId + merchant + amount)
 * For payments, we use paymentId as invoiceId
 */
export function generateInvoiceHash(
  invoiceId: string,
  merchantAddress: string,
  amount: string
): string {
  const data = `${invoiceId}${merchantAddress}${amount}`;
  const hash = createHash("sha256").update(data).digest("hex");
  return `0x${hash}`;
}

/**
 * Get payment proof status (with caching)
 */
export async function getPaymentProofStatus(paymentId: string) {
  // Import cache dynamically to avoid circular dependencies
  const { cache, cacheKeys } = await import("../lib/cache.js");
  const cacheKey = cacheKeys.paymentProof(paymentId);
  
  // Check cache first
  const cached = cache.get<{ exists: boolean; invoiceHash?: string; proofTxHash?: string; createdAt?: Date }>(cacheKey);
  if (cached) {
    return cached;
  }
  
  const proof = await storage.getPaymentProof(paymentId);
  
  let result: { exists: boolean; invoiceHash?: string; proofTxHash?: string; createdAt?: Date };
  
  if (proof && proof.proofTxHash) {
    result = {
      exists: true,
      invoiceHash: proof.invoiceHash,
      proofTxHash: proof.proofTxHash,
      createdAt: proof.createdAt,
    };
  } else {
    result = {
      exists: false,
    };
  }
  
  // Cache for 30 seconds
  cache.set(cacheKey, result, 30000);
  
  return result;
}

/**
 * Check if payment is eligible for proof recording
 * Must be CONFIRMED
 */
export function isPaymentEligibleForProof(payment: Payment): boolean {
  return payment.status === "confirmed" && !!payment.txHash;
}
