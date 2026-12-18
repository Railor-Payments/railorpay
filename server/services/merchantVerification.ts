/**
 * Merchant verification.
 *
 * A merchant is verified when an admin marked them verified, when they
 * finished business activation (name, country, business type and a
 * receiving address), or when they hold a merchant badge recorded before
 * badges were retired. Verification no longer needs an on-chain mint.
 */

import { storage } from "../storage.js";

export async function isMerchantVerified(merchantId: string): Promise<boolean> {
  const merchant = await storage.getMerchant(merchantId);
  if (!merchant) return false;
  if (merchant.status === "verified") return true;
  if (!merchant.walletAddress) return false;

  const profile = await storage.getMerchantProfile(merchant.walletAddress);
  if (!profile?.businessName?.trim()) return false;

  let verified = false;
  if (profile.activatedAt && profile.country && profile.businessType) {
    const addresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);
    verified = addresses.length > 0;
  }
  // Keep merchants who were verified through the retired badge.
  if (!verified) verified = !!(await storage.getMerchantBadge(merchantId));

  if (verified) await storage.updateMerchant(merchantId, { status: "verified" });
  return verified;
}
