/**
 * Refund Service
 * Handles non-custodial refunds - merchant wallet sends funds back to payer
 */

import { db, requireDb } from "../db.js";
import { refunds, payments, paymentTransferClaims } from "../../shared/schema.js";
import { eq, and, ne } from "drizzle-orm";
import { formatUnits, parseUnits } from "viem";
import { isSolana } from "../../shared/settlement.js";
import { CheckoutError, checkoutNetwork, tokenFor } from "./checkoutSpec.js";
import { verifySolanaRefund } from "./solanaReceipt.js";
import { dispatchWebhook } from "./webhookService.js";
import { getExplorerLink, verifyRefundTransfer } from "./arcService.js";

export interface RefundRequest {
  paymentId: string;
  merchantId: string;
  amount: string;
  currency: string;
  reason?: string;
}

/**
 * Create a refund intent
 * Note: This creates the refund record, but the actual transaction
 * must be initiated by the merchant's wallet (non-custodial)
 */
export async function createRefundIntent(request: RefundRequest) {
  const dbInstance = requireDb();
  // Verify payment exists and belongs to merchant
  const [payment] = await dbInstance
    .select()
    .from(payments)
    .where(
      and(eq(payments.id, request.paymentId), eq(payments.merchantId, request.merchantId))
    );

  if (!payment) {
    throw new Error("Payment not found");
  }

  if (payment.status === "refunded") {
    throw new Error("Payment already refunded");
  }

  if (payment.status !== "confirmed") {
    throw new Error("Can only refund confirmed payments");
  }

  if (request.currency !== payment.currency) throw new Error(`Refund this payment in ${payment.currency}`);
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(request.amount) || parseUnits(request.amount, 6) <= BigInt(0)) throw new Error("Enter an amount with up to 6 decimals");
  const left = parseUnits(payment.amount, 6) - await returned(payment.id);
  if (parseUnits(request.amount, 6) > left) throw new Error(`Refund amount cannot exceed ${formatUnits(left, 6)} ${payment.currency}`);

  // Create refund record
  const [refund] = await dbInstance
    .insert(refunds)
    .values({
      paymentId: request.paymentId,
      merchantId: request.merchantId,
      amount: request.amount,
      currency: request.currency || payment.currency,
      status: "pending",
      reason: request.reason,
    })
    .returning();

  return refund;
}

/** Money already sent back for a payment, in millionths. */
async function returned(paymentId: string, tx: Pick<ReturnType<typeof requireDb>, "select"> = requireDb()): Promise<bigint> {
  const done = await tx.select({ amount: refunds.amount }).from(refunds)
    .where(and(eq(refunds.paymentId, paymentId), eq(refunds.status, "completed")));
  return done.reduce((sum, refund) => sum + parseUnits(refund.amount, 6), BigInt(0));
}

/** Record a refund once the network shows the exact amount reached the customer's wallet. */
export async function completeRefund(refundId: string, txHash: string) {
  const dbInstance = requireDb();
  const [refund] = await dbInstance.select().from(refunds).where(eq(refunds.id, refundId));
  if (!refund) throw new CheckoutError(404, "Refund not found");
  const [payment] = await dbInstance.select().from(payments).where(eq(payments.id, refund.paymentId));
  if (!payment?.payerWallet) throw new CheckoutError(409, "The customer's wallet is not known for this payment.");
  const sol = isSolana(payment.paymentChainId);
  if (sol === txHash.startsWith("0x")) throw new CheckoutError(400, `This refund needs a ${sol ? "Solana" : "0x"} transaction.`);
  const hash = sol ? txHash : txHash.toLowerCase();
  if (refund.status === "completed") {
    if (refund.txHash === hash) return refund;
    throw new CheckoutError(409, "This refund is already recorded.");
  }

  const amount = parseUnits(refund.amount, 6);
  const token = tokenFor(payment);
  const check = await (sol ? verifySolanaRefund(payment.isTest, hash, payment.payerWallet, amount)
    : verifyRefundTransfer(payment.paymentChainId ?? checkoutNetwork(payment.isTest), hash, token, payment.payerWallet, amount)
  ).catch(() => { throw new CheckoutError(503, "The network could not be checked. Try again in a minute."); });
  if (check.state === "pending") throw new CheckoutError(425, "This transfer is not confirmed yet. Try again in a minute.");
  if (check.state === "invalid") throw new CheckoutError(422, `This transaction does not send ${formatUnits(amount, 6)} ${payment.currency} to the customer's wallet.`);
  if (check.timestamp < payment.createdAt) throw new CheckoutError(422, "This transfer was made before the payment.");

  const { completed, full } = await dbInstance.transaction(async tx => {
    // One refund at a time per payment, so the total is always right.
    await tx.select({ id: payments.id }).from(payments).where(eq(payments.id, payment.id)).for("update");
    const claimed = await tx.insert(paymentTransferClaims).values({ txHash: hash, paymentId: payment.id }).onConflictDoNothing().returning();
    if (!claimed.length) throw new CheckoutError(409, "This transaction is already recorded for a payment or refund.");
    const [completed] = await tx.update(refunds).set({ txHash: hash, status: "completed", updatedAt: new Date() })
      .where(and(eq(refunds.id, refundId), ne(refunds.status, "completed"))).returning();
    if (!completed) throw new CheckoutError(409, "This refund is already recorded.");
    // A part refund leaves the payment paid.
    const full = await returned(payment.id, tx) >= parseUnits(payment.amount, 6);
    if (full) await tx.update(payments).set({ status: "refunded", updatedAt: new Date() }).where(eq(payments.id, payment.id));
    return { completed, full };
  });

  const explorerLink = getExplorerLink(hash, payment.isTest, payment.paymentChainId);
  if (full) await dispatchWebhook(refund.merchantId, "payment.refunded", {
    type: "payment.refunded",
    data: {
      payment: { id: payment.id, amount: payment.amount, currency: payment.currency, status: "refunded" },
      refund: { id: refund.id, amount: refund.amount, txHash: hash, explorerLink },
    },
  });
  await dispatchWebhook(refund.merchantId, "refund.processed", {
    type: "refund.processed",
    data: { refundId: refund.id, paymentId: payment.id, amount: refund.amount, currency: refund.currency, fullyRefunded: full, txHash: hash, explorerLink },
  });
  return completed;
}

/**
 * Get refund by ID
 */
export async function getRefund(refundId: string) {
  const dbInstance = requireDb();
  const [refund] = await dbInstance
    .select()
    .from(refunds)
    .where(eq(refunds.id, refundId));

  return refund;
}

/**
 * Get refunds for a payment
 */
export async function getRefundsByPayment(paymentId: string) {
  const dbInstance = requireDb();
  return await dbInstance
    .select()
    .from(refunds)
    .where(eq(refunds.paymentId, paymentId));
}

