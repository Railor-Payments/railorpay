import { parseUnits } from "viem";
import { getPlatformFeeWallet } from "./platformFeeService.js";
import type { payments } from "../../shared/schema.js";

export const PREMIUM_PRICE = "10";

/** Premium takes test money until PREMIUM_LIVE=true is set, because live checkout has to be ready first. */
export const premiumIsTest = () => process.env.PREMIUM_LIVE !== "true";

/** Metadata is written by merchants, so it never proves a Premium purchase. The money has to reach Railor Pay. */
export async function paysForPremium(payment: Pick<typeof payments.$inferSelect, "merchantWallet" | "amount" | "isTest" | "currency">): Promise<boolean> {
  const platform = await getPlatformFeeWallet().catch(() => null);
  return !!platform && payment.merchantWallet?.toLowerCase() === platform.toLowerCase() &&
    payment.isTest === premiumIsTest() && ["USDC", "EURC"].includes(payment.currency) &&
    parseUnits(payment.amount, 6) >= parseUnits(PREMIUM_PRICE, 6);
}
