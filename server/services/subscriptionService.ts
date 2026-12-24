/**
 * Subscription Service
 * Non-custodial subscriptions: Generate recurring invoices, users pay via hosted checkout
 * NO automatic wallet debits - safe and compliant
 */

import { db } from "../db.js";
import { subscriptions, subscriptionSchedules, subscriptionInvoices, invoices, payments } from "../../shared/schema.js";
import { eq, and, lt, gte } from "drizzle-orm";
import { dispatchWebhook } from "./webhookService.js";
import { createPayment } from "./paymentService.js";
import { storage } from "../storage.js";
import { verifyMessage } from "viem";

export interface CreateSubscriptionRequest {
  merchantId: string;
  customerEmail: string;
  customerName?: string;
  amount: string;
  currency?: string;
  interval: "monthly" | "yearly";
  gracePeriodDays?: number;
  metadata?: Record<string, any>;
}

export interface Subscription {
  id: string;
  merchantId: string;
  customerEmail: string;
  customerName: string | null;
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  status: "active" | "paused" | "canceled" | "past_due";
  nextBillingAt: Date;
  gracePeriodDays: number;
  canceledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Calculate next billing date
 */
function calculateNextBillingDate(interval: "monthly" | "yearly"): Date {
  const now = new Date();
  const next = new Date(now);
  
  if (interval === "monthly") {
    next.setMonth(next.getMonth() + 1);
  } else {
    next.setFullYear(next.getFullYear() + 1);
  }
  
  return next;
}

/**
 * Create a subscription
 */
export async function createSubscription(request: CreateSubscriptionRequest): Promise<Subscription> {
  if (!db) throw new Error("Database not configured");
  const nextBillingAt = calculateNextBillingDate(request.interval);
  
  const [subscription] = await db
    .insert(subscriptions)
    .values({
      merchantId: request.merchantId,
      customerEmail: request.customerEmail,
      customerName: request.customerName || null,
      amount: request.amount,
      currency: request.currency || "USDC",
      interval: request.interval,
      status: "active",
      nextBillingAt,
      gracePeriodDays: request.gracePeriodDays || 7,
      metadata: request.metadata ? JSON.stringify(request.metadata) : null,
    })
    .returning();

  // Create initial schedule
  await db.insert(subscriptionSchedules).values({
    subscriptionId: subscription.id,
    scheduledAt: nextBillingAt,
    status: "pending",
  });

  // Dispatch webhook
  await dispatchWebhook(request.merchantId, "subscription.created", {
    type: "subscription.created",
    data: {
      id: subscription.id,
      customerEmail: subscription.customerEmail,
      amount: subscription.amount,
      currency: subscription.currency,
      interval: subscription.interval,
      nextBillingAt: subscription.nextBillingAt,
    },
  }).catch(console.error);

  // Send email notification (non-blocking) - only if opted in
  let sendActivationEmail = false;
  try {
    if (request.metadata) {
      const metadata = typeof request.metadata === "string" ? JSON.parse(request.metadata) : request.metadata;
      sendActivationEmail = metadata.sendSubscriptionActivationEmail === true;
    }
  } catch {
    // Invalid metadata, skip email
  }
  
  if (sendActivationEmail) {
    const { sendSubscriptionActivatedEmail } = await import("./emailService.js");
    sendSubscriptionActivatedEmail(request.merchantId, {
      id: subscription.id,
      customerEmail: subscription.customerEmail,
      amount: subscription.amount,
      currency: subscription.currency,
      interval: subscription.interval,
      sendEmail: true, // Explicitly pass opt-in flag
    }).catch((error) => {
      console.error("Failed to send subscription activated email:", error);
    });
  }

  return subscription as Subscription;
}

/**
 * Generate invoice for subscription billing cycle
 * Called by background job
 */
export async function generateSubscriptionInvoice(subscriptionId: string): Promise<void> {
  if (!db) throw new Error("Database not configured");
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  if (!subscription || subscription.status !== "active") {
    return; // Skip inactive subscriptions
  }

  // Check if invoice already exists for this billing period
  const now = new Date();
  const billingPeriodStart = new Date(subscription.nextBillingAt);
  billingPeriodStart.setDate(billingPeriodStart.getDate() - (subscription.interval === "monthly" ? 30 : 365));
  
  const existingInvoices = await db
    .select()
    .from(subscriptionInvoices)
    .where(
      and(
        eq(subscriptionInvoices.subscriptionId, subscriptionId),
        gte(subscriptionInvoices.billingPeriodStart, billingPeriodStart)
      )
    );

  if (existingInvoices.length > 0) {
    return; // Invoice already generated
  }

  // Get merchant wallet
  const merchant = await storage.getMerchant(subscription.merchantId);
  if (!merchant || !merchant.walletAddress) {
    throw new Error("Merchant wallet address not found");
  }

  // Create invoice
  const invoiceNumber = `SUB-${Date.now().toString(36).toUpperCase()}-${subscription.id.slice(0, 8).toUpperCase()}`;
  const invoice = await storage.createInvoice({
    merchantId: subscription.merchantId,
    invoiceNumber,
    amount: subscription.amount,
    currency: subscription.currency,
    customerEmail: subscription.customerEmail,
    customerName: subscription.customerName || null,
    description: `Subscription billing - ${subscription.interval}`,
    status: "sent",
  });

  // Create PaymentIntent for invoice
  const payment = await createPayment({
    merchantId: subscription.merchantId,
    amount: subscription.amount,
    currency: subscription.currency,
    settlementCurrency: subscription.currency,
    description: `Subscription payment - ${invoiceNumber}`,
    customerEmail: subscription.customerEmail,
    merchantWallet: merchant.walletAddress,
    isTest: true, // Match subscription test mode if needed
  });

  // Link invoice to payment
  await storage.updateInvoice(invoice.id, {
    paymentId: payment.id,
  });

  // Create subscription invoice record
  await db.insert(subscriptionInvoices).values({
    subscriptionId: subscription.id,
    invoiceId: invoice.id,
    paymentId: payment.id,
    billingPeriodStart,
    billingPeriodEnd: new Date(subscription.nextBillingAt),
  });

  // Update schedule
  await db
    .update(subscriptionSchedules)
    .set({
      executedAt: now,
      invoiceId: invoice.id,
      status: "executed",
    })
    .where(
      and(
        eq(subscriptionSchedules.subscriptionId, subscriptionId),
        eq(subscriptionSchedules.status, "pending")
      )
    );

  // Schedule next billing
  const nextBillingAt = calculateNextBillingDate(subscription.interval);
  await db
    .update(subscriptions)
    .set({
      nextBillingAt,
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId));

  // Create next schedule
  await db.insert(subscriptionSchedules).values({
    subscriptionId: subscription.id,
    scheduledAt: nextBillingAt,
    status: "pending",
  });

  // Dispatch webhook
  await dispatchWebhook(subscription.merchantId, "subscription.invoice_generated", {
    type: "subscription.invoice_generated",
    data: {
      subscriptionId: subscription.id,
      invoiceId: invoice.id,
      paymentId: payment.id,
      amount: subscription.amount,
      currency: subscription.currency,
      nextBillingAt,
    },
  }).catch(console.error);
}

/**
 * Check for past due subscriptions
 */
export async function checkPastDueSubscriptions(): Promise<void> {
  if (!db) throw new Error("Database not configured");
  const now = new Date();
  
  // Find subscriptions with unpaid invoices past grace period
  const pastDueSubscriptions = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "active"),
        lt(subscriptions.nextBillingAt, new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)) // 7 days past due
      )
    );

  for (const subscription of pastDueSubscriptions) {
    // Check if invoice is paid
    const recentInvoices = await db
      .select()
      .from(subscriptionInvoices)
      .where(eq(subscriptionInvoices.subscriptionId, subscription.id))
      .orderBy(subscriptionInvoices.createdAt)
      .limit(1);

    if (recentInvoices.length > 0) {
      const invoice = await storage.getInvoice(recentInvoices[0].invoiceId);
      if (invoice && invoice.status === "paid") {
        continue; // Invoice is paid, skip
      }
    }

    // Mark as past_due
    await db
      .update(subscriptions)
      .set({
        status: "past_due",
        updatedAt: now,
      })
      .where(eq(subscriptions.id, subscription.id));

    // Dispatch webhook
    await dispatchWebhook(subscription.merchantId, "subscription.past_due", {
      type: "subscription.past_due",
      data: {
        id: subscription.id,
        customerEmail: subscription.customerEmail,
        amount: subscription.amount,
        currency: subscription.currency,
      },
    }).catch(console.error);
  }
}

/**
 * Pause subscription
 */
export async function pauseSubscription(subscriptionId: string, merchantId: string): Promise<Subscription> {
  if (!db) throw new Error("Database not configured");
  const now = new Date();
  
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.id, subscriptionId),
        eq(subscriptions.merchantId, merchantId)
      )
    )
    .limit(1);

  if (!subscription) {
    throw new Error("Subscription not found");
  }

  if (subscription.status !== "active") {
    throw new Error(`Cannot pause subscription with status: ${subscription.status}`);
  }

  await db
    .update(subscriptions)
    .set({
      status: "paused",
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId));

  // Dispatch webhook
  await dispatchWebhook(merchantId, "subscription.paused", {
    type: "subscription.paused",
    data: {
      id: subscription.id,
      customerEmail: subscription.customerEmail,
    },
  }).catch(console.error);

  return {
    ...subscription,
    status: "paused" as const,
  };
}

/**
 * Resume subscription
 */
export async function resumeSubscription(subscriptionId: string, merchantId: string): Promise<Subscription> {
  const now = new Date();
  
  if (!db) throw new Error("Database not configured");
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.id, subscriptionId),
        eq(subscriptions.merchantId, merchantId)
      )
    )
    .limit(1);

  if (!subscription) {
    throw new Error("Subscription not found");
  }

  if (subscription.status !== "paused") {
    throw new Error(`Cannot resume subscription with status: ${subscription.status}`);
  }

  await db
    .update(subscriptions)
    .set({
      status: "active",
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId));

  // Dispatch webhook
  await dispatchWebhook(merchantId, "subscription.resumed", {
    type: "subscription.resumed",
    data: {
      id: subscription.id,
      customerEmail: subscription.customerEmail,
    },
  }).catch(console.error);

  return {
    ...subscription,
    status: "active" as const,
  };
}

/**
 * Cancel subscription
 */
export async function cancelSubscription(subscriptionId: string, merchantId: string): Promise<Subscription> {
  if (!db) throw new Error("Database not configured");
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.id, subscriptionId),
        eq(subscriptions.merchantId, merchantId)
      )
    )
    .limit(1);

  if (!subscription) {
    throw new Error("Subscription not found");
  }

  const now = new Date();
  await db
    .update(subscriptions)
    .set({
      status: "canceled",
      canceledAt: now,
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId));

  const [updated] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  // Dispatch webhook
  await dispatchWebhook(merchantId, "subscription.canceled", {
    type: "subscription.canceled",
    data: {
      id: updated.id,
      customerEmail: updated.customerEmail,
      canceledAt: updated.canceledAt,
    },
  }).catch(console.error);

  return updated as Subscription;
}

/**
 * Get subscriptions for merchant
 */
export async function getSubscriptions(merchantId: string): Promise<Subscription[]> {
  if (!db) throw new Error("Database not configured");
  const subs = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.merchantId, merchantId))
    .orderBy(subscriptions.createdAt);

  return subs as Subscription[];
}

/**
 * Get subscription checkout details (public, for customer-facing page)
 */
export async function getSubscriptionCheckout(subscriptionId: string): Promise<any> {
  if (!db) throw new Error("Database not configured");
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  if (!subscription) {
    throw new Error("Subscription not found");
  }

  // Get merchant details
  const merchant = await storage.getMerchant(subscription.merchantId);
  if (!merchant) {
    throw new Error("Merchant not found");
  }

  // Get merchant profile for business name
  const merchantProfile = merchant.walletAddress 
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  return {
    id: subscription.id,
    merchantName: merchantProfile?.businessName || merchant.name || "Merchant",
    merchantWallet: merchant.walletAddress,
    amount: subscription.amount,
    currency: subscription.currency,
    interval: subscription.interval,
    nextBillingAt: subscription.nextBillingAt,
    status: subscription.status,
    isAuthorized: !!subscription.customerWallet,
  };
}

/**
 * Authorize subscription (customer signs mandate)
 */
export async function authorizeSubscription(
  subscriptionId: string,
  authorization: {
    customerWallet: string;
    signature: string;
    message: string;
  }
): Promise<Subscription> {
  if (!db) throw new Error("Database not configured");

  // Get subscription
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  if (!subscription) {
    throw new Error("Subscription not found");
  }

  if (subscription.status !== "active") {
    throw new Error(`Cannot authorize subscription with status: ${subscription.status}`);
  }

  // Verify signature
  try {
    const isValid = await verifyMessage({
      address: authorization.customerWallet as `0x${string}`,
      message: authorization.message,
      signature: authorization.signature as `0x${string}`,
    });

    if (!isValid) {
      throw new Error("Invalid signature");
    }
  } catch (error) {
    throw new Error(`Signature verification failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Verify message contains subscription details
  const messageLower = authorization.message.toLowerCase();
  const expectedParts = [
    subscription.id.toLowerCase(),
    subscription.amount,
    subscription.interval.toLowerCase(),
  ];

  const messageValid = expectedParts.every(part => messageLower.includes(part));
  if (!messageValid) {
    throw new Error("Signature message does not match subscription details");
  }

  // Get merchant wallet
  const merchant = await storage.getMerchant(subscription.merchantId);
  if (!merchant || !merchant.walletAddress) {
    throw new Error("Merchant wallet address not found");
  }

  // Update subscription with authorization
  const now = new Date();
  const [updated] = await db
    .update(subscriptions)
    .set({
      customerWallet: authorization.customerWallet.toLowerCase(),
      mandateSignature: authorization.signature,
      authorizedAmount: subscription.amount,
      status: "active",
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId))
    .returning();

  // Dispatch webhook
  await dispatchWebhook(subscription.merchantId, "subscription.authorized", {
    type: "subscription.authorized",
    data: {
      id: updated.id,
      customerWallet: updated.customerWallet,
      amount: updated.amount,
      currency: updated.currency,
      interval: updated.interval,
    },
  }).catch(console.error);

  return updated as Subscription;
}

/**
 * Execute automatic billing for authorized subscription
 * NOTE: This creates a payment record. For true on-chain automation, 
 * a smart contract subscription pattern (EIP-2612 permit or similar) would be needed.
 */
export async function executeSubscriptionBilling(subscriptionId: string): Promise<void> {
  if (!db) throw new Error("Database not configured");
  
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  if (!subscription || subscription.status !== "active") {
    return; // Skip inactive subscriptions
  }

  // Only process authorized subscriptions (with customer wallet)
  if (!subscription.customerWallet || !subscription.authorizedAmount) {
    // Fall back to invoice-based billing for non-authorized subscriptions
    await generateSubscriptionInvoice(subscriptionId);
    return;
  }

  // Get merchant wallet
  const merchant = await storage.getMerchant(subscription.merchantId);
  if (!merchant || !merchant.walletAddress) {
    throw new Error("Merchant wallet address not found");
  }

  const now = new Date();
  
  // Create payment record for subscription billing
  // NOTE: This payment requires the customer's wallet to execute the transfer.
  // For true automation, a smart contract subscription pattern would be needed.
  const payment = await createPayment({
    merchantId: subscription.merchantId,
    amount: subscription.authorizedAmount,
    currency: subscription.currency || "USDC",
    settlementCurrency: subscription.currency || "USDC",
    description: `Subscription payment - ${subscription.interval}`,
    customerEmail: subscription.customerEmail,
    merchantWallet: merchant.walletAddress,
    isTest: true,
    metadata: JSON.stringify({
      subscriptionId: subscription.id,
      subscriptionBilling: true,
      authorizedAmount: subscription.authorizedAmount,
      interval: subscription.interval,
    }),
  });

  // Create invoice for this billing cycle
  const invoiceNumber = `SUB-${Date.now().toString(36).toUpperCase()}-${subscription.id.slice(0, 8).toUpperCase()}`;
  const invoice = await storage.createInvoice({
    merchantId: subscription.merchantId,
    invoiceNumber,
    amount: subscription.authorizedAmount,
    currency: subscription.currency,
    customerEmail: subscription.customerEmail,
    customerName: subscription.customerName || null,
    description: `Subscription billing - ${subscription.interval}`,
    status: "sent",
    paymentId: payment.id,
  });

  // Create subscription invoice record
  const billingPeriodStart = subscription.lastBilledAt || subscription.createdAt;
  const billingPeriodEnd = new Date(subscription.nextBillingAt);
  
  await db.insert(subscriptionInvoices).values({
    subscriptionId: subscription.id,
    invoiceId: invoice.id,
    paymentId: payment.id,
    billingPeriodStart: billingPeriodStart instanceof Date ? billingPeriodStart : new Date(billingPeriodStart),
    billingPeriodEnd,
  });

  // Update subscription: set lastBilledAt and calculate nextBillingAt
  const nextBillingAt = calculateNextBillingDate(subscription.interval);
  await db
    .update(subscriptions)
    .set({
      lastBilledAt: now,
      nextBillingAt,
      updatedAt: now,
    })
    .where(eq(subscriptions.id, subscriptionId));

  // Update schedule
  await db
    .update(subscriptionSchedules)
    .set({
      executedAt: now,
      invoiceId: invoice.id,
      status: "executed",
    })
    .where(
      and(
        eq(subscriptionSchedules.subscriptionId, subscriptionId),
        eq(subscriptionSchedules.status, "pending")
      )
    );

  // Create next schedule
  await db.insert(subscriptionSchedules).values({
    subscriptionId: subscription.id,
    scheduledAt: nextBillingAt,
    status: "pending",
  });

  // Dispatch webhook for subscription charge
  await dispatchWebhook(subscription.merchantId, "subscription.charged", {
    type: "subscription.charged",
    data: {
      subscriptionId: subscription.id,
      invoiceId: invoice.id,
      paymentId: payment.id,
      amount: subscription.authorizedAmount,
      currency: subscription.currency,
      nextBillingAt,
      // NOTE: Payment requires customer wallet to execute transfer
      // For true automation, a smart contract subscription pattern would be needed
    },
  }).catch(console.error);

  // Send email notification (non-blocking) - only if opted in
  let sendChargedEmail = false;
  try {
    if (subscription.metadata) {
      const metadata = typeof subscription.metadata === "string" ? JSON.parse(subscription.metadata) : subscription.metadata;
      sendChargedEmail = metadata.sendSubscriptionChargedEmail === true;
    }
  } catch {
    // Invalid metadata, skip email
  }
  
  if (sendChargedEmail) {
    const { sendSubscriptionChargedEmail } = await import("./emailService.js");
    sendSubscriptionChargedEmail(subscription.merchantId, {
      id: subscription.id,
      customerEmail: subscription.customerEmail,
      amount: subscription.authorizedAmount || subscription.amount,
      currency: subscription.currency,
      invoiceId: invoice.id,
      sendEmail: true, // Explicitly pass opt-in flag
    }).catch((error) => {
      console.error("Failed to send subscription charged email:", error);
    });
  }

  // Also dispatch subscription.billed for backward compatibility
  await dispatchWebhook(subscription.merchantId, "subscription.billed", {
    type: "subscription.billed",
    data: {
      subscriptionId: subscription.id,
      invoiceId: invoice.id,
      paymentId: payment.id,
      amount: subscription.authorizedAmount,
      currency: subscription.currency,
      nextBillingAt,
    },
  }).catch(console.error);
}

/**
 * Background job: Process subscription schedules
 */
export async function processSubscriptionSchedules(): Promise<void> {
  if (!db) throw new Error("Database not configured");
  const now = new Date();
  
  // Find pending schedules that are due
  const dueSchedules = await db
    .select()
    .from(subscriptionSchedules)
    .where(
      and(
        eq(subscriptionSchedules.status, "pending"),
        lt(subscriptionSchedules.scheduledAt, now)
      )
    );

  for (const schedule of dueSchedules) {
    try {
      // Check if subscription is authorized (has customer wallet)
      const [subscription] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, schedule.subscriptionId))
        .limit(1);

      // Skip paused or canceled subscriptions
      if (subscription?.status !== "active") {
        console.log(`[Subscription] Skipping ${subscription.status} subscription ${schedule.subscriptionId}`);
        continue;
      }

      if (subscription?.customerWallet && subscription?.authorizedAmount) {
        // Execute automatic billing for authorized subscription
        await executeSubscriptionBilling(schedule.subscriptionId);
      } else {
        // Fall back to invoice-based billing for non-authorized subscriptions
        await generateSubscriptionInvoice(schedule.subscriptionId);
      }
    } catch (error) {
      console.error(`Failed to process subscription ${schedule.subscriptionId}:`, error);
      // Mark schedule as failed
      await db
        .update(subscriptionSchedules)
        .set({ status: "failed" })
        .where(eq(subscriptionSchedules.id, schedule.id));
      
      // Dispatch subscription.failed webhook
      const [subscription] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, schedule.subscriptionId))
        .limit(1);
      
      if (subscription) {
        await dispatchWebhook(subscription.merchantId, "subscription.failed", {
          type: "subscription.failed",
          data: {
            subscriptionId: subscription.id,
            scheduleId: schedule.id,
            error: error instanceof Error ? error.message : "Subscription billing failed",
          },
        }).catch(console.error);
      }
    }
  }

  // Check for past due subscriptions
  await checkPastDueSubscriptions();
}

