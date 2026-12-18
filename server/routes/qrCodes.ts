import { receivingAddress } from "../services/receivingAddress.js";
import { destinations, settlementFields } from "../../shared/settlement.js";
import { solanaOwner,solanaFee } from "../services/solanaReceipt.js";
import { parseUnits } from "viem";
import { getArcChainConfig } from "../services/arcService.js";
import { createPayment } from "../services/paymentService.js";
import { publicOrigin } from "../lib/publicOrigin.js";
import { rateLimit } from "../middleware/rateLimit.js";
/**
 * QR Code Routes
 * Handles QR code creation and management
 */

import { Express, Request, Response, NextFunction } from "express";
import { storage } from "../storage.js";
import { z } from "zod";
import type { InsertQRCode } from "../../shared/schema.js";

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

const routeSchema = z.object({destination:z.enum(destinations),solanaWallet:z.string().trim().max(44).optional()});
const createQRCodeSchema = z.object({
  destination:z.enum(destinations).default("USDC"),solanaWallet:z.string().trim().max(44).optional(),
  amountType: z.enum(["fixed", "open"]),
  amount: z.string().optional(),
  description: z.string().optional(),
  expiresInMinutes: z.coerce.number().positive().optional(),
  isTest: z.coerce.boolean().optional(),
});

export function registerQRCodeRoutes(app: Express) {
  app.post("/api/qr/:wallet/checkout", rateLimit, async (req, res) => {
    const input = z.object({
      amount: z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/).refine(v => Number(v) > 0),
      currency: z.enum(["USDC", "EURC"]).default("USDC"),
      qrCodeId: z.string().uuid().optional(),
    }).safeParse(req.body);
    if (!input.success || !/^0x[0-9a-f]{40}$/i.test(req.params.wallet)) {
      return res.status(400).json({ error: "Invalid QR payment details." });
    }
    try {
      const { amount, currency, qrCodeId } = input.data;
      const code = qrCodeId ? await storage.getQRCode(qrCodeId) : null;
      if (qrCodeId && !code) return res.status(404).json({ error: "Unknown QR code." });
      const wallet = req.params.wallet.toLowerCase();
      const merchant = code ? await storage.getMerchant(code.merchantId) : await storage.getMerchantByWalletAddress(wallet);
      const recipient = merchant && await receivingAddress(merchant);
      if (!merchant || !recipient || recipient.toLowerCase() !== wallet) return res.status(404).json({ error: "Unknown recipient." });
      const saved=code?await storage.getGlobalConfig("qr-settlement:"+code.id):null;
      const route=routeSchema.parse(saved?JSON.parse(saved.value):{destination:code?"USDC":currency});
      const fields=settlementFields(route.destination,code?.isTest??true,route.solanaWallet);
      if(currency!==fields.currency)return res.status(400).json({error:"Currency does not match the merchant QR."});
      if (code?.expiresAt && code.expiresAt <= new Date()) return res.status(410).json({ error: "QR code expired." });
      if (code?.amountType === "fixed" && (!code.amount || parseUnits(code.amount, 6) !== parseUnits(amount, 6))) {
        return res.status(400).json({ error: "The amount must match the fixed QR amount." });
      }
      const isTest = code?.isTest ?? true;
      if (!isTest && (merchant.status !== "verified" || getArcChainConfig().chainId === 5042002)) {
        return res.status(409).json({ error: "Live payments are unavailable for this QR code." });
      }
      const payment = await createPayment({ merchantId: merchant.id, merchantWallet: route.destination==="USDC_SOLANA" ? fields.solanaWallet || "" : recipient,
        amount, ...fields, isTest, description: code?.description ?? undefined });
      return res.status(201).json({ id: payment.id, checkoutUrl: `${publicOrigin()}/checkout/${payment.id}` });
    } catch (error) {
      console.error("QR checkout creation failed", error);
      return res.status(503).json({ error: "Unable to open checkout." });
    }
  });

  // Get all QR codes for merchant
  app.get("/api/qr-codes", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "No merchant found" });
      }

      const qrCodes = await storage.getQRCodes(req.session.merchantId);
      res.json(qrCodes);
    } catch (error) {
      console.error("Get QR codes error:", error);
      res.status(500).json({ error: "Failed to get QR codes" });
    }
  });

  // Create QR code
  app.post("/api/qr-codes", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "No merchant found" });
      }

      // Verify merchant exists
      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      const result = createQRCodeSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { amountType, amount, description, expiresInMinutes, isTest } = result.data;

      if (!await receivingAddress(merchant)) return res.status(409).json({error:"Set a receiving address first."});
      if (isTest === false && (merchant.status !== "verified" || getArcChainConfig().chainId !== 5042)) {
        return res.status(409).json({error:"Live QR codes require a verified merchant and Arc mainnet."});
      }
      // Validate fixed amount
      if (amountType === "fixed") {
        if (!amount || !/^\d{1,12}(?:\.\d{1,6})?$/.test(amount) || Number(amount) <= 0) {
          return res.status(400).json({ error: "Enter a positive amount with up to six decimal places" });
        }
      }

      // Calculate expiresAt if expiresInMinutes is provided
      let expiresAt: Date | null = null;
      if (expiresInMinutes) {
        expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + expiresInMinutes);
      }

      // Prepare QR code data
      // Drizzle's decimal type accepts string representation of numbers
      const qrCodeData: InsertQRCode = {
        merchantId: req.session.merchantId,
        amountType,
        amount: amountType === "fixed" && amount && amount.trim() !== "" ? amount : null,
        description: description || null,
        expiresAt,
        isTest: isTest !== undefined ? isTest : true,
      };

      const {destination,solanaWallet}=result.data;
      if(destination==="USDC_SOLANA"){
        const test=isTest??true;
        const fee=solanaFee(test);
        if(!solanaWallet || !solanaOwner(solanaWallet) || solanaWallet===fee) return res.status(400).json({error:"Enter a Solana owner address."});
        if(!fee || !solanaOwner(fee) || !(test?process.env.SOLANA_DEVNET_RPC_URL && process.env.VITE_SOLANA_DEVNET_RPC_URL:process.env.SOLANA_MAINNET_RPC_URL && process.env.VITE_SOLANA_MAINNET_RPC_URL))
          return res.status(503).json({error:"Solana checkout is not configured yet."});
      }
      const qrCode = await storage.createQRCode(qrCodeData,{destination,solanaWallet:destination==="USDC_SOLANA"?solanaWallet:undefined});

      res.json({...qrCode,destination});
    } catch (error: any) {
      console.error("Create QR code error:", error);
      // Log more details about the error
      if (error?.message) {
        console.error("Error message:", error.message);
      }
      if (error?.code) {
        console.error("Error code:", error.code);
      }
      if (error?.detail) {
        console.error("Error detail:", error.detail);
      }
      
      // Check if it's a missing table error
      if (error?.code === "42P01" || error?.message?.includes("does not exist")) {
        console.error("\n❌ Database table 'qr_codes' does not exist!");
        console.error("To fix this, run: npm run db:push\n");
        return res.status(500).json({ 
          error: "Database table missing",
          message: "The qr_codes table does not exist. Please run 'npm run db:push' to create it."
        });
      }
      
      res.status(500).json({ error: "Failed to create QR code" });
    }
  });

  // Get QR code by ID
  app.get("/api/qr-codes/:id", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "No merchant found" });
      }

      const qrCode = await storage.getQRCode(req.params.id);
      if (!qrCode) {
        return res.status(404).json({ error: "QR code not found" });
      }

      if (qrCode.merchantId !== req.session.merchantId) {
        return res.status(403).json({ error: "Access denied" });
      }

      res.json(qrCode);
    } catch (error) {
      console.error("Get QR code error:", error);
      res.status(500).json({ error: "Failed to get QR code" });
    }
  });
}

