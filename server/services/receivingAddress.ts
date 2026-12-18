import { storage } from "../storage.js";
import { parseReceivingAddress } from "../../shared/receivingAddress.js";

export const receivingKey = (merchantId: string) => "receiving-address:" + merchantId;

// A payment destination is never a sign-in identity or proof of ownership.
export async function receivingAddress(merchant: { id: string; walletAddress?: string | null }) {
  if (merchant.walletAddress) return merchant.walletAddress;
  const saved = await storage.getGlobalConfig(receivingKey(merchant.id));
  return parseReceivingAddress(saved?.value);
}
