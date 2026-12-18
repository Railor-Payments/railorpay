import { requireDb } from "../db.js";
import { notifications } from "../../shared/schema.js";

type PaymentEvent = {
  merchantId: string;
  id: string;
  amount: string | number;
  currency: string;
  isTest?: boolean | null;
  reason?: string;
};

function money(amount: string | number, currency: string) {
  const value = Number(amount);
  const shown = Number.isFinite(value)
    ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })
    : String(amount);
  return `${shown} ${currency}`;
}

/**
 * Writes an in-dashboard notification for a payment outcome. Never throws:
 * a missing notification must not block confirming or failing a payment.
 */
export async function notifyPaymentOutcome(kind: "confirmed" | "failed", event: PaymentEvent): Promise<void> {
  try {
    const mode = event.isTest ? " (test)" : "";
    const ref = event.id.slice(0, 8);
    const row =
      kind === "confirmed"
        ? {
            title: `Payment received${mode}`,
            message: `${money(event.amount, event.currency)} confirmed on-chain. Payment ${ref}.`,
            type: "success",
          }
        : {
            title: `Payment failed${mode}`,
            message: `${money(event.amount, event.currency)} did not complete${event.reason ? `: ${event.reason.replace(/[.\s]+$/, "")}.` : "."} Payment ${ref}.`,
            type: "error",
          };
    await requireDb().insert(notifications).values({ merchantId: event.merchantId, ...row });
  } catch (error) {
    console.error("Failed to create merchant notification:", error);
  }
}
