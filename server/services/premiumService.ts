/**
 * Premium Service
 * Manages merchant premium subscription status and lifecycle
 */

import { db, requireDb } from "../db.js";
import { merchants, subscriptions } from "../../shared/schema.js";
import { eq, and, lte } from "drizzle-orm";
import { storage } from "../storage.js";

export type PremiumStatus = "inactive" | "active" | "past_due" | "canceled" | "expired";
export type PremiumPlan = "free" | "premium" | "enterprise";

export interface PremiumStatusResult {
  isPremium: boolean;
  status: PremiumStatus;
  plan: PremiumPlan;
  expiresAt: Date | null;
  currency: string | null;
  startedAt: Date | null;
  subscriptionId: string | null;
}

/**
 * Get premium status for a merchant
 * Single source of truth for premium checks
 */
export async function getPremiumStatusForMerchant(merchantId: string): Promise<PremiumStatusResult> {
  const dbInstance = requireDb();
  
  const [merchant] = await dbInstance
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    throw new Error("Merchant not found");
  }

  const now = new Date();
  const expiresAt = merchant.premiumExpiresAt ? new Date(merchant.premiumExpiresAt) : null;
  
  // Premium is active if:
  // 1. premiumStatus === "active", "paused", or "canceled" (cancelled subscriptions remain active until expiry)
  // 2. premiumExpiresAt > now
  // 3. isPremium === true (or status is "canceled" with future expiry - auto-fix isPremium in that case)
  const hasValidStatus = merchant.premiumStatus === "active" || 
                        merchant.premiumStatus === "paused" || 
                        merchant.premiumStatus === "canceled";
  const hasFutureExpiry = expiresAt !== null && expiresAt > now;
  
  // If status is "canceled" with future expiry but isPremium is false, auto-fix it
  if (merchant.premiumStatus === "canceled" && hasFutureExpiry && merchant.isPremium === false) {
    await dbInstance
      .update(merchants)
      .set({
        isPremium: true, // Fix: cancelled subscriptions should have isPremium=true until expiry
        premiumLastVerifiedAt: now,
      })
      .where(eq(merchants.id, merchantId));
    console.log(`[Premium] Auto-fixed isPremium for canceled subscription (merchant ${merchantId})`);
  }
  
  const isActive = hasValidStatus && 
                  (merchant.isPremium === true || (merchant.premiumStatus === "canceled" && hasFutureExpiry)) &&
                  hasFutureExpiry;

  // Map subscription status to premium status
  let effectiveStatus = (merchant.premiumStatus || "inactive") as PremiumStatus;
  if (isActive && merchant.premiumStatus === "paused") {
    // If subscription is paused but premium hasn't expired, show as active
    // (premium features still work until expiry)
    effectiveStatus = "active";
  }
  // Note: If status is "canceled" but still within expiry period, keep status as "canceled"
  // to indicate it won't renew, but isPremium will be true so features still work

  return {
    isPremium: isActive,
    status: effectiveStatus,
    plan: (merchant.premiumPlan || "free") as PremiumPlan,
    expiresAt,
    currency: merchant.premiumCurrency || null,
    startedAt: merchant.premiumStartedAt ? new Date(merchant.premiumStartedAt) : null,
    subscriptionId: merchant.premiumSubscriptionId || null,
  };
}

/**
 * Ensure premium status is up to date
 * Checks expiry and updates status if needed
 * Called before any premium-gated operation
 */
export async function ensurePremiumUpToDate(merchantId: string): Promise<PremiumStatusResult> {
  const dbInstance = requireDb();
  const now = new Date();
  
  const [merchant] = await dbInstance
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    throw new Error("Merchant not found");
  }

  // If premium has expired, disable it
  if (
    merchant.isPremium === true &&
    merchant.premiumExpiresAt &&
    new Date(merchant.premiumExpiresAt) <= now
  ) {
    await dbInstance
      .update(merchants)
      .set({
        isPremium: false,
        premiumStatus: "expired",
        premiumPlan: "free",
        premiumLastVerifiedAt: now,
      })
      .where(eq(merchants.id, merchantId));

    console.log(`[Premium] Merchant ${merchantId} premium expired, disabled`);
  }

  return getPremiumStatusForMerchant(merchantId);
}

/**
 * Activate premium for a merchant
 * Called when premium subscription payment is confirmed
 */
export async function activatePremium(
  merchantId: string,
  options: {
    subscriptionId: string;
    currency: "USDC" | "EURC";
    expiresAt: Date;
    customerEmail?: string;
    paymentLinkId?: string;
    txHash?: string;
  }
): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  // Check if already active (idempotency)
  const current = await getPremiumStatusForMerchant(merchantId);
  const isNewActivation = !current.isPremium || current.status !== "active";
  
  if (current.isPremium && current.status === "active") {
    // If already active and expiry is in future, extend it
    if (current.expiresAt && current.expiresAt > now) {
      await dbInstance
        .update(merchants)
        .set({
          premiumExpiresAt: options.expiresAt,
          premiumLastVerifiedAt: now,
          premiumTxHashLast: options.txHash || null,
        })
        .where(eq(merchants.id, merchantId));
      console.log(`[Premium] Merchant ${merchantId} premium extended to ${options.expiresAt.toISOString()}`);
      return;
    }
  }

  // Activate premium
  await dbInstance
    .update(merchants)
    .set({
      isPremium: true,
      premiumStatus: "active",
      premiumPlan: "premium",
      premiumCurrency: options.currency,
      premiumStartedAt: current.startedAt || now,
      premiumExpiresAt: options.expiresAt,
      premiumSubscriptionId: options.subscriptionId,
      premiumPaymentLinkId: options.paymentLinkId || null,
      premiumLastVerifiedAt: now,
      premiumCustomerEmail: options.customerEmail || null,
      premiumTxHashLast: options.txHash || null,
      // Auto-enable emails for premium plan
      emailEnabled: true,
      emailPlanLimit: 5, // Premium: 5 recipients max
    })
    .where(eq(merchants.id, merchantId));

  console.log(`[Premium] Merchant ${merchantId} premium activated until ${options.expiresAt.toISOString()}`);

  // Send email notification for new activations
  if (isNewActivation) {
    try {
      const { sendPremiumActivatedEmail } = await import("./emailService.js");
      await sendPremiumActivatedEmail(merchantId, {
        expiresAt: options.expiresAt,
        currency: options.currency,
      }).catch(console.error);
    } catch (error) {
      console.error("[Premium] Failed to send activation email:", error);
    }
  }
}

/**
 * Extend premium expiry (for renewals)
 */
export async function extendPremiumExpiry(
  merchantId: string,
  newExpiresAt: Date,
  txHash?: string
): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  await dbInstance
    .update(merchants)
    .set({
      premiumExpiresAt: newExpiresAt,
      premiumLastVerifiedAt: now,
      premiumTxHashLast: txHash || undefined,
      premiumStatus: "active", // Ensure status is active on renewal
    })
    .where(eq(merchants.id, merchantId));

  console.log(`[Premium] Merchant ${merchantId} premium extended to ${newExpiresAt.toISOString()}`);
}

/**
 * Grant complimentary Premium time (referrals, admin invites, trials).
 * Extends from current expiry if still premium; otherwise starts from now.
 */
export async function grantPremiumBonusDays(
  merchantId: string,
  days: number,
  reason: string
): Promise<Date> {
  const dbInstance = requireDb();
  const now = new Date();

  const [merchant] = await dbInstance
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    throw new Error("Merchant not found");
  }

  const currentExpiry = merchant.premiumExpiresAt ? new Date(merchant.premiumExpiresAt) : null;
  const hasFuturePremium =
    merchant.isPremium === true &&
    currentExpiry !== null &&
    currentExpiry > now &&
    merchant.premiumStatus !== "expired";

  const base = hasFuturePremium && currentExpiry ? currentExpiry : now;
  const newExpiry = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

  await dbInstance
    .update(merchants)
    .set({
      isPremium: true,
      premiumStatus: "active",
      premiumPlan: "premium",
      premiumStartedAt: merchant.premiumStartedAt || now,
      premiumExpiresAt: newExpiry,
      premiumLastVerifiedAt: now,
      emailEnabled: true,
      emailPlanLimit: merchant.emailPlanLimit ?? 5,
    })
    .where(eq(merchants.id, merchantId));

  console.log(
    `[Premium] Bonus +${days}d for merchant ${merchantId} (${reason}) until ${newExpiry.toISOString()}`
  );
  return newExpiry;
}

/**
 * Cancel premium subscription
 */
export async function cancelPremium(merchantId: string): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  // Get merchant directly from database to check actual status
  const [merchant] = await dbInstance
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    throw new Error("Merchant not found");
  }

  const expiresAt = merchant.premiumExpiresAt ? new Date(merchant.premiumExpiresAt) : null;
  const isStillActive = merchant.isPremium === true && 
                       expiresAt !== null && 
                       expiresAt > now &&
                       merchant.premiumStatus !== "expired";

  // If premium is active (or paused), mark as canceled but keep active until expiry
  if (isStillActive && (merchant.premiumStatus === "active" || merchant.premiumStatus === "paused")) {
    await dbInstance
      .update(merchants)
      .set({
        premiumStatus: "canceled",
        isPremium: true, // Explicitly keep isPremium as true until expiry
        premiumLastVerifiedAt: now,
      })
      .where(eq(merchants.id, merchantId));
    
    // Also cancel the subscription if it exists
    if (merchant.premiumSubscriptionId) {
      try {
        const { cancelSubscription } = await import("./subscriptionService.js");
        await cancelSubscription(merchant.premiumSubscriptionId, merchantId);
      } catch (error) {
        console.error(`[Premium] Failed to cancel subscription ${merchant.premiumSubscriptionId}:`, error);
      }
    }
    
    console.log(`[Premium] Merchant ${merchantId} premium canceled (will expire at ${expiresAt?.toISOString()})`);
  }
}

/**
 * Sync premium status with subscription status
 * Called when subscription is paused/resumed
 */
export async function syncPremiumWithSubscription(merchantId: string): Promise<void> {
  const dbInstance = requireDb();
  const current = await getPremiumStatusForMerchant(merchantId);
  
  if (!current.subscriptionId) {
    return; // No subscription to sync
  }

  try {
    const { db } = await import("../db.js");
    const { subscriptions } = await import("../../shared/schema.js");
    const [subscription] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, current.subscriptionId))
      .limit(1);

    if (subscription) {
      // Sync premium status with subscription status
      // If subscription is paused, premium should still be active but we track the status
      // Premium expires at the expiry date regardless of subscription status
      await dbInstance
        .update(merchants)
        .set({
          premiumStatus: subscription.status === "paused" ? "active" : subscription.status === "canceled" ? "canceled" : "active",
          premiumLastVerifiedAt: new Date(),
        })
        .where(eq(merchants.id, merchantId));
    }
  } catch (error) {
    console.error(`[Premium] Failed to sync with subscription:`, error);
  }
}

/**
 * Mark premium as past due
 */
export async function markPremiumPastDue(merchantId: string): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  await dbInstance
    .update(merchants)
    .set({
      premiumStatus: "past_due",
      premiumLastVerifiedAt: now,
    })
    .where(eq(merchants.id, merchantId));

  console.log(`[Premium] Merchant ${merchantId} premium marked as past_due`);
}

/**
 * Expire premium immediately (failsafe)
 */
export async function expirePremium(merchantId: string): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  const current = await getPremiumStatusForMerchant(merchantId);
  
  if (current.isPremium && current.expiresAt && current.expiresAt <= now) {
    await dbInstance
      .update(merchants)
      .set({
        isPremium: false,
        premiumStatus: "expired",
        premiumPlan: "free",
        premiumLastVerifiedAt: now,
        // Disable emails when premium expires
        emailEnabled: false,
        emailPlanLimit: null,
      })
      .where(eq(merchants.id, merchantId));

    console.log(`[Premium] Merchant ${merchantId} premium expired`);

    // Send expiration email
    try {
      const { sendPremiumExpiredEmail } = await import("./emailService.js");
      await sendPremiumExpiredEmail(merchantId).catch(console.error);
    } catch (error) {
      console.error("[Premium] Failed to send expiration email:", error);
    }
  }
}

// Legacy function - keeping for backward compatibility
export async function expirePremiumLegacy(merchantId: string): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();

  // Get current status before expiring
  const current = await getPremiumStatusForMerchant(merchantId);
  const wasActive = current.isPremium && current.status === "active";

  await dbInstance
    .update(merchants)
    .set({
      isPremium: false,
      premiumStatus: "expired",
      premiumPlan: "free",
      premiumLastVerifiedAt: now,
      // Disable emails when premium expires
      emailEnabled: false,
      emailPlanLimit: null,
    })
    .where(eq(merchants.id, merchantId));

  console.log(`[Premium] Merchant ${merchantId} premium expired`);

  // Send email notification if it was active
  if (wasActive) {
    try {
      const { sendPremiumExpiredEmail } = await import("./emailService.js");
      await sendPremiumExpiredEmail(merchantId).catch(console.error);
    } catch (error) {
      console.error("[Premium] Failed to send expiry email:", error);
    }
  }
}

/**
 * Find all merchants with expired premium (for cron job)
 */
export async function findExpiredPremiumMerchants(): Promise<string[]> {
  const dbInstance = requireDb();
  const now = new Date();

  const expired = await dbInstance
    .select({ id: merchants.id })
    .from(merchants)
    .where(
      and(
        eq(merchants.isPremium, true),
        lte(merchants.premiumExpiresAt, now)
      )
    );

  return expired.map(m => m.id);
}
