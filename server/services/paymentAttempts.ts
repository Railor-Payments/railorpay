import { and, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { parseUnits } from "viem";
import { requireDb } from "../db.js";
import { checkoutIntentMessage } from "../../shared/checkoutFee.js";
import { isSolana } from "../../shared/settlement.js";
import { paymentAttempts, payments, paymentTransferClaims } from "../../shared/schema.js";
import { checkoutBlock, findCheckoutTransfers, transferFailed } from "./arcService.js";
import { BLOCKED, isBlocked } from "./blockedMerchants.js";
import { CheckoutError, checkoutNetwork, getCheckoutSpec } from "./checkoutSpec.js";
import { signedByPayer } from "./payerSignature.js";
import { confirmPayment } from "./paymentService.js";
import { solanaOwner } from "./solanaReceipt.js";

type Attempt = typeof paymentAttempts.$inferSelect;
const OPEN = ["created", "pending", "expired"] as const;
const KEEP_TRYING = 3 * 24 * 60 * 60 * 1000;
const MAX_PER_PAYMENT = 20;

export type AttemptInput = { payerWallet: string; payerSignature?: string; platformFeeTxHash?: string; txHash?: string; customerEmail?: string; droppedTxHash?: string };

/** Record what a customer has done so far. Returns every transfer known for them, so nobody pays twice. */
export async function saveAttempt(paymentId: string, input: AttemptInput) {
  const db = requireDb();
  const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId));
  if (!payment) throw new CheckoutError(404, "Payment not found.");
  if (!OPEN.includes(payment.status as typeof OPEN[number])) throw new CheckoutError(409, "This payment is no longer open.");
  // Money that is already on its way still gets recorded.
  if (!input.txHash && await isBlocked(payment.merchantId, payment.merchantWallet)) throw new CheckoutError(403, BLOCKED);
  const sol = isSolana(payment.paymentChainId);
  const payer = sol ? input.payerWallet : input.payerWallet.toLowerCase();
  let startBlock: number | null = null;
  const [saved] = await db.select().from(paymentAttempts).where(and(eq(paymentAttempts.paymentId, paymentId), eq(paymentAttempts.payerWallet, payer)));
  if (sol) {
    // The order number is inside the Solana transaction itself, so it needs no separate signature.
    if (!solanaOwner(payer) || !input.txHash || input.txHash.startsWith("0x")) throw new CheckoutError(422, "Invalid Solana transaction.");
  } else {
    const spec = await getCheckoutSpec(payment);
    if (!/^0x[0-9a-f]{40}$/.test(payer) || !input.payerSignature ||
        (input.payerSignature !== saved?.payerSignature && !await signedByPayer(spec.chainId, payer, [checkoutIntentMessage(paymentId, spec.chainId, payer)], input.payerSignature)))
      throw new CheckoutError(422, "The payer must sign for this checkout.");
    if (!saved) startBlock = await checkoutBlock(spec.chainId).catch(() => null);
  }
  if (!saved) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(paymentAttempts).where(eq(paymentAttempts.paymentId, paymentId));
    if (count >= MAX_PER_PAYMENT) throw new CheckoutError(429, "Too many attempts on this payment.");
  }
  const known = {
    ...(input.payerSignature ? { payerSignature: input.payerSignature } : {}),
    ...(input.platformFeeTxHash ? { feeTxHash: input.platformFeeTxHash.toLowerCase() } : {}),
    ...(input.txHash ? { txHash: sol ? input.txHash : input.txHash.toLowerCase() } : {}),
    ...(input.customerEmail ? { customerEmail: input.customerEmail } : {}),
  };
  // Forget a transfer that was cancelled or failed. Otherwise the customer would wait for it forever.
  const forget = async (hash: string | null | undefined, given?: string) => !!hash && !given &&
    (hash === input.droppedTxHash?.toLowerCase() || await transferFailed(payment.paymentChainId ?? checkoutNetwork(payment.isTest), hash).catch(() => false));
  if (saved && !sol) {
    if (await forget(saved.feeTxHash, input.platformFeeTxHash)) Object.assign(known, { feeTxHash: null });
    if (await forget(saved.txHash, input.txHash)) Object.assign(known, { txHash: null });
  }
  let [attempt] = await db.insert(paymentAttempts).values({ paymentId, payerWallet: payer, startBlock, ...known })
    .onConflictDoUpdate({ target: [paymentAttempts.paymentId, paymentAttempts.payerWallet], set: { ...known, updatedAt: new Date(), closedAt: null, note: null } })
    .returning();
  if (saved && !sol && (!attempt.txHash || !attempt.feeTxHash)) attempt = await fillTransfers(attempt, payment).catch(() => attempt);
  return { platformFeeTxHash: attempt.feeTxHash, txHash: attempt.txHash };
}

/** Look on the network for transfers whose hash never reached us, for example when a phone closed the page. */
async function fillTransfers(attempt: Attempt, payment: typeof payments.$inferSelect, replace = false): Promise<Attempt> {
  if (attempt.startBlock === null) return attempt;
  const db = requireDb(), spec = await getCheckoutSpec(payment), fee = spec.platformFeeInfo;
  const look = async (recipient: string, amount: string, skip: string | null) => {
    const hashes = await findCheckoutTransfers(spec.chainId, { token: spec.tokenAddress, payer: attempt.payerWallet, recipient, amount: parseUnits(amount, 6) }, attempt.startBlock!);
    if (!hashes.length) return null;
    const used = new Set((await db.select({ hash: paymentTransferClaims.txHash }).from(paymentTransferClaims).where(inArray(paymentTransferClaims.txHash, hashes))).map(row => row.hash));
    // The same customer may be paying two equal orders. Leave transfers that belong to the other one.
    const others = await db.select({ fee: paymentAttempts.feeTxHash, tx: paymentAttempts.txHash }).from(paymentAttempts)
      .where(and(ne(paymentAttempts.paymentId, attempt.paymentId), or(inArray(paymentAttempts.txHash, hashes), inArray(paymentAttempts.feeTxHash, hashes))));
    for (const other of others) for (const hash of [other.fee, other.tx]) if (hash) used.add(hash);
    return hashes.find(hash => !used.has(hash) && hash !== skip) ?? null;
  };
  const feeTxHash = fee.wallet && (replace || !attempt.feeTxHash) ? await look(fee.wallet, fee.feeAmount, null) ?? attempt.feeTxHash : attempt.feeTxHash;
  const txHash = replace || !attempt.txHash ? await look(spec.merchantWallet, fee.netMerchantAmount, feeTxHash) ?? attempt.txHash : attempt.txHash;
  if (feeTxHash === attempt.feeTxHash && txHash === attempt.txHash) return attempt;
  const [updated] = await db.update(paymentAttempts).set({ feeTxHash, txHash, updatedAt: new Date() })
    .where(and(eq(paymentAttempts.paymentId, attempt.paymentId), eq(paymentAttempts.payerWallet, attempt.payerWallet))).returning();
  return updated ?? attempt;
}

async function finish(attempt: Attempt): Promise<boolean> {
  const db = requireDb();
  const mine = and(eq(paymentAttempts.paymentId, attempt.paymentId), eq(paymentAttempts.payerWallet, attempt.payerWallet));
  const [payment] = await db.select().from(payments).where(eq(payments.id, attempt.paymentId));
  const sol = isSolana(payment.paymentChainId);
  const submit = (from: Attempt) => confirmPayment(from.paymentId, from.txHash!, from.payerWallet, {
    platformFeeTxHash: from.feeTxHash ?? undefined, payerSignature: from.payerSignature ?? undefined,
    ...(from.customerEmail ? { customerEmail: from.customerEmail, sendCheckoutEmail: true } : {}),
  });
  try {
    if (!sol) attempt = await fillTransfers(attempt, payment);
    if (!attempt.txHash) return false;
    try { await submit(attempt); }
    catch (error) {
      // Some smart wallets report their own reference, not the network's hash. Look for the real transfer.
      if (sol || !(error instanceof CheckoutError) || ![422, 425].includes(error.status)) throw error;
      const found = await fillTransfers(attempt, payment, true);
      if (found.txHash === attempt.txHash && found.feeTxHash === attempt.feeTxHash) throw error;
      await submit(found);
    }
    await db.update(paymentAttempts).set({ closedAt: new Date(), note: "confirmed" }).where(mine);
    return true;
  } catch (error) {
    // 425 and 503 mean "ask again later". Anything else will not change by itself.
    if (error instanceof CheckoutError && ![425, 503].includes(error.status))
      await db.update(paymentAttempts).set({ closedAt: new Date(), note: error.message.slice(0, 300) }).where(mine);
    return false;
  }
}

/** Finish started checkouts: all of them on a schedule, or one payment when someone looks at it. */
export async function finishAttempts(paymentId?: string, limit = 25): Promise<number> {
  const db = requireDb();
  // Claim rows first, so two servers never work on the same one.
  const due = await db.transaction(async tx => {
    const rows = await tx.select({ attempt: paymentAttempts }).from(paymentAttempts).innerJoin(payments, eq(payments.id, paymentAttempts.paymentId))
      .where(and(
        isNull(paymentAttempts.closedAt), inArray(payments.status, [...OPEN]),
        gt(paymentAttempts.updatedAt, new Date(Date.now() - KEEP_TRYING)),
        sql`(${paymentAttempts.checkedAt} is null or ${paymentAttempts.checkedAt} < now() - interval '10 seconds')`,
        paymentId ? eq(paymentAttempts.paymentId, paymentId) : undefined))
      .orderBy(sql`${paymentAttempts.checkedAt} asc nulls first`).limit(limit)
      .for("update", { of: paymentAttempts, skipLocked: true });
    for (const { attempt } of rows) await tx.update(paymentAttempts).set({ checkedAt: new Date() })
      .where(and(eq(paymentAttempts.paymentId, attempt.paymentId), eq(paymentAttempts.payerWallet, attempt.payerWallet)));
    return rows.map(row => row.attempt);
  });
  let confirmed = 0;
  for (const attempt of due) if (await finish(attempt)) confirmed++;
  return confirmed;
}
