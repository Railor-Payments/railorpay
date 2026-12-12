/**
 * Platform Fee Service
 * Manages global platform fee configuration and ensures 0.5% fee is applied
 */

import { db, requireDb } from "../db.js";
import { feeRules, globalConfig } from "../../shared/schema.js";
import { eq, and, isNull } from "drizzle-orm";
import { storage } from "../storage.js";

import { PLATFORM_FEE_BPS as PLATFORM_FEE_BASIS_POINTS, checkoutAmounts } from "../../shared/checkoutFee.js";
const PLATFORM_FEE_WALLET_KEY = "PLATFORM_FEE_WALLET";
const PLATFORM_FEE_RATE_KEY = "PLATFORM_FEE_RATE";

/**
 * Get platform fee wallet address from global config
 * Falls back to environment variable
 */
export async function getPlatformFeeWallet(): Promise<string> {
  // First try database config
  const config = await storage.getGlobalConfig(PLATFORM_FEE_WALLET_KEY);
  if (config && config.value) {
    return config.value;
  }
  
  // Fall back to environment variable
  if (process.env.PLATFORM_FEE_WALLET) {
    // Auto-save to database for future use
    try {
      await storage.upsertGlobalConfig({
        key: PLATFORM_FEE_WALLET_KEY,
        value: process.env.PLATFORM_FEE_WALLET,
        description: "Platform fee collection wallet address (from environment variable)",
        updatedBy: null,
      });
      console.log(`✅ Saved PLATFORM_FEE_WALLET from environment to global config`);
    } catch (error) {
      console.warn("Failed to save PLATFORM_FEE_WALLET to database:", error);
    }
    return process.env.PLATFORM_FEE_WALLET;
  }
  
  // If still not configured, throw error with helpful message
  throw new Error(
    "Platform fee wallet not configured. " +
    "Please set PLATFORM_FEE_WALLET in your .env file or configure it in the admin panel. " +
    "Example: PLATFORM_FEE_WALLET=0xYourWalletAddress"
  );
}

/**
 * Get platform fee rate (as percentage)
 */
export function getPlatformFeeRate(): number {
  return PLATFORM_FEE_BASIS_POINTS / 100; // 0.5%
}

/**
 * Get platform fee rate as basis points
 */
export function getPlatformFeeBasisPoints(): number {
  return PLATFORM_FEE_BASIS_POINTS;
}

export async function calculatePlatformFee(amount: number | string, _merchantId?: string): Promise<number> {
  return Number(checkoutAmounts(String(amount)).fee);
}

export async function calculateNetMerchantAmount(amount: number | string, _merchantId?: string): Promise<number> {
  return Number(checkoutAmounts(String(amount)).net);
}

/**
 * Ensure global platform fee rule exists
 * Called on startup or when needed
 */
export async function ensureGlobalPlatformFeeRule(): Promise<void> {
  const dbInstance = requireDb();
  
  // Check if global platform fee rule exists
  const existingRules = await dbInstance
    .select()
    .from(feeRules)
    .where(
      and(
        isNull(feeRules.merchantId),
        eq(feeRules.feeType, "platform"),
        eq(feeRules.currency, "USDC"),
        eq(feeRules.active, true)
      )
    )
    .limit(1);

  if (existingRules.length === 0) {
    // Create global platform fee rule
    await dbInstance.insert(feeRules).values({
      merchantId: null, // Global rule
      feeType: "platform",
      feeBasisPoints: PLATFORM_FEE_BASIS_POINTS,
      feeFixedAmount: null,
      currency: "USDC",
      active: true,
    });
    console.log("✅ Created global platform fee rule (0.5%)");
  } else {
    // Ensure it's set to 0.5%
    const rule = existingRules[0];
    if (rule.feeBasisPoints !== PLATFORM_FEE_BASIS_POINTS) {
      await dbInstance
        .update(feeRules)
        .set({
          feeBasisPoints: PLATFORM_FEE_BASIS_POINTS,
          updatedAt: new Date(),
        })
        .where(eq(feeRules.id, rule.id));
      console.log("✅ Updated global platform fee rule to 0.5%");
    }
  }

  // Also create for EURC if needed
  const eurcRules = await dbInstance
    .select()
    .from(feeRules)
    .where(
      and(
        isNull(feeRules.merchantId),
        eq(feeRules.feeType, "platform"),
        eq(feeRules.currency, "EURC"),
        eq(feeRules.active, true)
      )
    )
    .limit(1);

  if (eurcRules.length === 0) {
    await dbInstance.insert(feeRules).values({
      merchantId: null,
      feeType: "platform",
      feeBasisPoints: PLATFORM_FEE_BASIS_POINTS,
      feeFixedAmount: null,
      currency: "EURC",
      active: true,
    });
    console.log("✅ Created global platform fee rule for EURC (0.5%)");
  }
}

/**
 * Initialize platform fee system
 * Ensures global rule exists and wallet is configured
 */
export async function initializePlatformFeeSystem(): Promise<void> {
  await ensureGlobalPlatformFeeRule();
  
  // Check if platform fee wallet is configured
  const walletConfig = await storage.getGlobalConfig(PLATFORM_FEE_WALLET_KEY);
  if (!walletConfig) {
    console.warn("⚠️  Platform fee wallet not configured. Set PLATFORM_FEE_WALLET in global config.");
  } else {
    console.log(`✅ Platform fee wallet configured: ${walletConfig.value}`);
  }

  // Store fee rate in global config for dashboard display
  const rateConfig = await storage.getGlobalConfig(PLATFORM_FEE_RATE_KEY);
  if (!rateConfig) {
    // Try to get an admin user ID for updatedBy, or use null if none exists
    let adminUserId: string | null = null;
    try {
      const allAdmins = await storage.getAllAdminUsers();
      if (allAdmins && allAdmins.length > 0) {
        adminUserId = allAdmins[0].id;
      }
    } catch (error) {
      // If we can't get admin users, continue with null
      console.warn("Could not get admin user for platform fee config, using null for updatedBy");
    }
    
    try {
      await storage.upsertGlobalConfig({
        key: PLATFORM_FEE_RATE_KEY,
        value: "0.5",
        description: "Platform fee rate as percentage (0.5 = 0.5%)",
        updatedBy: adminUserId || null,
      });
    } catch (error) {
      console.warn("Failed to store platform fee rate in global config:", error);
      // Don't throw - this is not critical for platform fee functionality
    }
  }
}
