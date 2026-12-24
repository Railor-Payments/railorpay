import { formatUnits, parseUnits } from "viem";

export const PLATFORM_FEE_BPS = 50;

// Round once to the smallest supported token unit; both legs must sum to the invoice.
export function checkoutAmounts(amount: string) {
  if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(amount)) throw new Error("Invalid payment amount");
  const gross = parseUnits(amount, 6);
  if (gross <= BigInt(0)) throw new Error("Amount must be positive");
  const fee = (gross * BigInt(PLATFORM_FEE_BPS) + BigInt(5000)) / BigInt(10000);
  return { fee: formatUnits(fee, 6), net: formatUnits(gross - fee, 6) };
}

/** An off-chain link between the payer's transfers and exactly one checkout. */
export function checkoutAuthorizationMessage(paymentId: string, chainId: number, txHash: string, platformFeeTxHash?: string) {
  return [
    "Railor Pay checkout authorization",
    "Payment: " + paymentId,
    "Chain: " + chainId,
    "Merchant transfer: " + txHash.toLowerCase(),
    "Processing fee transfer: " + (platformFeeTxHash?.toLowerCase() ?? "none"),
  ].join("\n");
}

/** Signed before paying. It ties the payer to one order, so the order completes even if their page closes. */
export function checkoutIntentMessage(paymentId: string, chainId: number, payer: string) {
  return [
    "Start my Railor Pay payment",
    "Payment: " + paymentId,
    "Chain: " + chainId,
    "Paying from: " + payer.toLowerCase(),
    "Signing is free and does not move any money.",
  ].join("\n");
}
