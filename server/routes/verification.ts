import type { Express, Request } from "express";
import { isMerchantVerified } from "../services/merchantVerification.js";
import { storage } from "../storage.js";
import { optionalApiKey } from "../middleware/apiKeyAuth.js";

async function currentMerchant(req: Request) {
  if (req.merchant) return req.merchant;
  if (req.session?.merchantId) return storage.getMerchant(req.session.merchantId);
  return undefined;
}

export function registerVerificationRoutes(app: Express) {
  // The /api/badges paths stay so older dashboards and scripts keep working.
  app.get(["/api/merchant/verification", "/api/badges/verification"], optionalApiKey, async (req, res) => {
    try {
      const merchant = await currentMerchant(req);
      if (!merchant) return res.status(401).json({ error: "Not authenticated" });
      res.json({ verified: await isMerchantVerified(merchant.id) });
    } catch (error) {
      console.error("Verification check error:", error);
      res.status(500).json({ error: "Failed to check verification" });
    }
  });

  // Public check by receiving address, for the verified mark on checkout.
  app.get(["/api/merchant/verification/:walletAddress", "/api/badges/verification/:walletAddress"], async (req, res) => {
    try {
      const wallet = req.params.walletAddress.toLowerCase();
      if (!/^0x[a-f0-9]{40}$/.test(wallet)) return res.status(400).json({ error: "Invalid wallet address" });
      const merchant = await storage.getMerchantByWalletAddress(wallet);
      res.json({ verified: merchant ? await isMerchantVerified(merchant.id) : false });
    } catch (error) {
      console.error("Public verification check error:", error);
      res.status(500).json({ error: "Failed to check verification" });
    }
  });
}
