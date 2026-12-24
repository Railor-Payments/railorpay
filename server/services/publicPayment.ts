import type { Payment } from "../../shared/schema.js";

/** Metadata the checkout page draws. Everything else in it is the merchant's own business. */
function shownMetadata(raw: string | null | undefined): string | null {
  try {
    const all = JSON.parse(raw || "{}");
    const shown: Record<string, unknown> = {};
    for (const key of ["products", "productImages", "productImage", "images"]) if (all?.[key] !== undefined) shown[key] = all[key];
    if (typeof all?.businessDetails?.supportEmail === "string") shown.businessDetails = { supportEmail: all.businessDetails.supportEmail };
    return Object.keys(shown).length ? JSON.stringify(shown) : null;
  } catch { return null; }
}

/** What anyone holding a checkout link may see: enough to pay, nothing about who else is involved. */
export function publicPayment(payment: Payment) {
  const { id, amount, currency, settlementCurrency, paymentAsset, paymentChainId, status, description, merchantWallet, txHash, settlementTime, isDemo, isTest, expiresAt, createdAt } = payment;
  return { id, amount, currency, settlementCurrency, paymentAsset, paymentChainId, status, description, merchantWallet, txHash, settlementTime, isDemo, isTest, expiresAt, createdAt,
    metadata: shownMetadata(payment.metadata) };
}
