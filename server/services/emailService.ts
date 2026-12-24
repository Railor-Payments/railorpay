import { publicOrigin } from "../lib/publicOrigin.js";
/**
 * Email Notification Service
 * Granular, opt-in, rate-limited email system
 * Non-blocking and optional - failures should never affect payment flow
 */

import { db, requireDb } from "../db.js";
import { merchants, emailConfig, emailLogs } from "../../shared/schema.js";
import { eq, and, sql } from "drizzle-orm";
import { storage } from "../storage.js";

// Email configuration
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "Railor Pay <no-reply@pay.railor.xyz>";
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const BASE_URL = publicOrigin();

// Resend client (lazy loaded)
let resendClient: any = null;

async function getResendClient() {
  if (!resendClient && RESEND_API_KEY) {
    try {
      const { Resend } = await import("resend");
      resendClient = new Resend(RESEND_API_KEY);
    } catch (error) {
      console.error("[Email] Failed to initialize Resend:", error);
    }
  }
  return resendClient;
}

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/** Merchants and customers choose this text, so it must never be read as HTML. */
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Get or create global email config (singleton)
 */
async function getEmailConfig() {
  const dbInstance = requireDb();
  const configs = await dbInstance.select().from(emailConfig).limit(1);

  if (configs.length === 0) {
    // Create default config
    const [newConfig] = await dbInstance
      .insert(emailConfig)
      .values({
        emailGloballyEnabled: true,
        emailTotalSentCount: 0,
        emailDailySentCount: 0,
        emailMonthlySentCount: 0,
        emailHardLimitMonthly: 3000,
      })
      .returning();
    return newConfig;
  }

  return configs[0];
}

/**
 * Reset daily/monthly counters if needed
 */
async function resetCountersIfNeeded(config: typeof emailConfig.$inferSelect) {
  const dbInstance = requireDb();
  const now = new Date();
  const updates: any = {};

  // Reset daily counter if needed
  if (!config.lastDailyReset ||
    new Date(config.lastDailyReset).toDateString() !== now.toDateString()) {
    updates.emailDailySentCount = 0;
    updates.lastDailyReset = now;
  }

  // Reset monthly counter if needed (first day of month)
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  if (!config.lastMonthlyReset ||
    new Date(config.lastMonthlyReset) < firstOfMonth) {
    updates.emailMonthlySentCount = 0;
    updates.lastMonthlyReset = now;
  }

  if (Object.keys(updates).length > 0) {
    await dbInstance
      .update(emailConfig)
      .set(updates)
      .where(eq(emailConfig.id, config.id));
  }
}

/**
 * Log email attempt
 */
async function logEmailAttempt(params: {
  merchantId?: string;
  eventType: string;
  to: string;
  provider: string;
  status: "sent" | "failed" | "skipped";
  reason?: string;
}) {
  try {
    const dbInstance = requireDb();
    await dbInstance.insert(emailLogs).values({
      merchantId: params.merchantId || null,
      eventType: params.eventType,
      to: params.to,
      provider: params.provider,
      status: params.status,
      reason: params.reason || null,
    });
  } catch (error) {
    console.error("[Email] Failed to log email attempt:", error);
  }
}

/**
 * Update email counters
 */
async function incrementEmailCounters() {
  try {
    const dbInstance = requireDb();
    await dbInstance
      .update(emailConfig)
      .set({
        emailTotalSentCount: sql`${emailConfig.emailTotalSentCount} + 1`,
        emailDailySentCount: sql`${emailConfig.emailDailySentCount} + 1`,
        emailMonthlySentCount: sql`${emailConfig.emailMonthlySentCount} + 1`,
      });
  } catch (error) {
    console.error("[Email] Failed to increment counters:", error);
  }
}

/**
 * Send email via Resend (production or development if API key is configured)
 */
async function sendEmailViaProvider(options: EmailOptions): Promise<{ success: boolean; provider: string; error?: string }> {
  // Use Resend if API key is configured (works in both production and development)
  if (RESEND_API_KEY) {
    try {
      const client = await getResendClient();
      if (!client) {
        throw new Error("Resend client not initialized");
      }

      const result = await client.emails.send({
        from: EMAIL_FROM,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text || options.html.replace(/<[^>]*>/g, ''),
      });

      if (result.error) {
        throw new Error(result.error.message || "Resend API error");
      }

      console.log(`[Email] ✅ Email sent via Resend to ${options.to} (${IS_PRODUCTION ? 'production' : 'development'} mode)`);
      return { success: true, provider: "resend" };
    } catch (error: any) {
      console.error("[Email] Resend error:", error);
      return { success: false, provider: "resend", error: error.message };
    }
  }

  // No API key configured: Log email but don't send
  console.log("[Email] ⚠️  Would send email but RESEND_API_KEY not configured:", {
    to: options.to,
    subject: options.subject,
    from: EMAIL_FROM,
    mode: IS_PRODUCTION ? "production" : "development",
  });

  return { success: false, provider: "none", error: "RESEND_API_KEY not configured" };
}

/**
 * Check if recipient can be added (Premium limit check)
 */
async function canAddRecipient(merchantId: string, recipientEmail: string): Promise<{ allowed: boolean; reason?: string }> {
  const dbInstance = requireDb();
  const merchant = await dbInstance
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (merchant.length === 0) {
    return { allowed: false, reason: "merchant_not_found" };
  }

  const m = merchant[0];

  // Enterprise: unlimited
  if (m.premiumPlan === "enterprise") {
    return { allowed: true };
  }

  // Free: not allowed
  if (m.premiumPlan === "free") {
    return { allowed: false, reason: "free_plan_no_emails" };
  }

  // Premium: check 5 recipient limit
  if (m.premiumPlan === "premium") {
    const recipients = m.emailRecipients || [];
    const emailLower = recipientEmail.toLowerCase().trim();

    // Already in list? Allow
    if (recipients.some((r: string) => r.toLowerCase() === emailLower)) {
      return { allowed: true };
    }

    // Check limit
    if (recipients.length >= (m.emailPlanLimit || 5)) {
      return { allowed: false, reason: "premium_limit_reached" };
    }

    // Add to recipients list
    await dbInstance
      .update(merchants)
      .set({
        emailRecipients: sql`array_append(${merchants.emailRecipients}, ${recipientEmail})`,
        emailRecipientsUsed: sql`${merchants.emailRecipientsUsed} + 1`,
      })
      .where(eq(merchants.id, merchantId));

    return { allowed: true };
  }

  return { allowed: false, reason: "unknown_plan" };
}

/**
 * Main email sending function with all safety checks
 */
export async function sendTransactionalEmail(params: {
  merchantId: string;
  eventType: "payment.success" | "payment.failed" | "invoice.sent" | "checkout.confirmation" | "subscription.created" | "subscription.charged" | "subscription.failed" | "premium.activated";
  to: string;
  payload: {
    subject: string;
    html: string;
    text?: string;
  };
}): Promise<{ sent: boolean; reason?: string }> {
  try {
    console.log(`[Email] 🔍 Starting email send process for ${params.eventType} to ${params.to}`);
    const dbInstance = requireDb();

    // 1. Check global email enabled
    const config = await getEmailConfig();
    await resetCountersIfNeeded(config);

    if (!config.emailGloballyEnabled) {
      console.log(`[Email] ❌ Email skipped: globally disabled`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: "none",
        status: "skipped",
        reason: "globally_disabled",
      });
      return { sent: false, reason: "globally_disabled" };
    }

    // 2. Check monthly limit
    if (config.emailMonthlySentCount >= config.emailHardLimitMonthly) {
      console.log(`[Email] ❌ Email skipped: monthly limit exceeded (${config.emailMonthlySentCount}/${config.emailHardLimitMonthly})`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: "none",
        status: "skipped",
        reason: "monthly_limit_exceeded",
      });
      return { sent: false, reason: "monthly_limit_exceeded" };
    }

    // 3. Get merchant
    const merchant = await dbInstance
      .select()
      .from(merchants)
      .where(eq(merchants.id, params.merchantId))
      .limit(1);

    if (merchant.length === 0) {
      console.log(`[Email] ❌ Email skipped: merchant not found (${params.merchantId})`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: "none",
        status: "skipped",
        reason: "merchant_not_found",
      });
      return { sent: false, reason: "merchant_not_found" };
    }

    const m = merchant[0];
    console.log(`[Email] 📋 Merchant found: plan=${m.premiumPlan}, emailEnabled=${m.emailEnabled}`);

    // 4. Check plan (free = no emails)
    if (m.premiumPlan === "free") {
      console.log(`[Email] ❌ Email skipped: merchant on free plan (emails require premium/enterprise)`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: "none",
        status: "skipped",
        reason: "free_plan",
      });
      return { sent: false, reason: "free_plan" };
    }

    // 5. Check merchant email enabled
    if (!m.emailEnabled) {
      console.log(`[Email] ❌ Email skipped: merchant email disabled`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: "none",
        status: "skipped",
        reason: "merchant_disabled",
      });
      return { sent: false, reason: "merchant_disabled" };
    }

    // 6. Check recipient limit (Premium only)
    if (m.premiumPlan === "premium") {
      const recipientCheck = await canAddRecipient(params.merchantId, params.to);
      if (!recipientCheck.allowed) {
        await logEmailAttempt({
          merchantId: params.merchantId,
          eventType: params.eventType,
          to: params.to,
          provider: "none",
          status: "skipped",
          reason: recipientCheck.reason || "recipient_limit",
        });
        return { sent: false, reason: recipientCheck.reason || "recipient_limit" };
      }
    }

    // 7. Send email
    console.log(`[Email] 📤 Attempting to send email via provider...`);
    const result = await sendEmailViaProvider({
      to: params.to,
      subject: params.payload.subject,
      html: params.payload.html,
      text: params.payload.text,
    });

    if (result.success) {
      console.log(`[Email] ✅ Email sent successfully via ${result.provider}`);
      await incrementEmailCounters();
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: result.provider,
        status: "sent",
      });
      return { sent: true };
    } else {
      console.log(`[Email] ❌ Email failed: ${result.error}`);
      await logEmailAttempt({
        merchantId: params.merchantId,
        eventType: params.eventType,
        to: params.to,
        provider: result.provider,
        status: "failed",
        reason: result.error,
      });
      return { sent: false, reason: result.error };
    }
  } catch (error: any) {
    console.error("[Email] sendTransactionalEmail error:", error);
    await logEmailAttempt({
      merchantId: params.merchantId,
      eventType: params.eventType,
      to: params.to,
      provider: "none",
      status: "failed",
      reason: error.message,
    });
    return { sent: false, reason: error.message };
  }
}

// Legacy functions (backward compatibility) - now check opt-in flags
export async function sendPaymentSuccessEmail(
  merchantId: string,
  payment: {
    id: string;
    amount: string;
    currency: string;
    customerEmail: string;
    txHash?: string;
    description?: string;
    sendEmail?: boolean; // Opt-in flag
  }
): Promise<void> {
  // Only send if explicitly opted in
  if (!payment.sendEmail) {
    console.log(`[Email] ⏭️  Skipping email for payment ${payment.id} - sendEmail flag is ${payment.sendEmail}`);
    return;
  }

  console.log(`[Email] 📧 Attempting to send payment success email for payment ${payment.id} to ${payment.customerEmail}`);

  const merchant = await storage.getMerchant(merchantId);
  const merchantProfile = merchant?.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
  const invoiceUrl = `${BASE_URL}/invoice/${payment.id}`;

  await sendTransactionalEmail({
    merchantId,
    eventType: "payment.success",
    to: payment.customerEmail,
    payload: {
      subject: `Payment Confirmed - ${merchantName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Payment Confirmed</h2>
          <p>Your payment has been successfully processed.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Amount:</strong> ${esc(String(payment.amount))} ${esc(String(payment.currency))}</p>
            ${payment.description ? `<p><strong>Description:</strong> ${esc(String(payment.description))}</p>` : ""}
            ${payment.txHash ? `<p><strong>Transaction:</strong> ${esc(String(payment.txHash))}</p>` : ""}
          </div>
          <p><a href="${invoiceUrl}">View Invoice</a></p>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from ${esc(String(merchantName))} via Railor Pay.
          </p>
        </div>
      `,
      text: `Payment Confirmed\n\nYour payment of ${payment.amount} ${payment.currency} has been successfully processed.\n\nView Invoice: ${invoiceUrl}`,
    },
  });
}

export async function sendInvoiceReceiptEmail(
  merchantId: string,
  invoice: {
    id: string;
    invoiceNumber: string;
    customerEmail: string;
    amount: string;
    currency: string;
    sendEmail?: boolean; // Opt-in flag
    kind?: "sent" | "paid";
  }
): Promise<void> {
  // Only send if explicitly opted in
  if (!invoice.sendEmail) {
    return;
  }

  const merchant = await storage.getMerchant(merchantId);
  const merchantProfile = merchant?.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
  const invoiceUrl = `${BASE_URL}/invoice/${invoice.id}`;

  if (invoice.kind === "sent") {
    const name = esc(merchantName), number = esc(invoice.invoiceNumber);
    const amount = `${esc(String(parseFloat(invoice.amount)))} ${esc(invoice.currency)}`;
    await sendTransactionalEmail({
      merchantId,
      eventType: "invoice.sent",
      to: invoice.customerEmail,
      payload: {
        subject: `Invoice ${invoice.invoiceNumber} from ${merchantName}: ${parseFloat(invoice.amount)} ${invoice.currency} due`,
        html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1c1917">
          <p style="color:#57534e;margin:0 0 6px">${name} sent you an invoice</p>
          <h1 style="font-size:30px;margin:0 0 4px">${amount}</h1>
          <p style="color:#57534e;margin:0 0 22px">Invoice ${number}</p>
          <a href="${invoiceUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#5a0124;color:#fff;font-weight:600;text-decoration:none">View and pay</a>
          <p style="color:#78716c;font-size:12px;margin-top:28px">Pay with a stablecoin wallet. Sent by ${name} through Railor Pay.</p>
        </div>
      `,
      },
    });
    return;
  }

  await sendTransactionalEmail({
    merchantId,
    eventType: "invoice.sent",
    to: invoice.customerEmail,
    payload: {
      subject: `Invoice Receipt - ${invoice.invoiceNumber}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Invoice Receipt</h2>
          <p>Thank you for your payment.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Invoice:</strong> ${esc(invoice.invoiceNumber)}</p>
            <p><strong>Amount:</strong> ${esc(invoice.amount)} ${esc(invoice.currency)}</p>
          </div>
          <p><a href="${invoiceUrl}">View Invoice</a></p>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from ${esc(merchantName)} via Railor Pay.
          </p>
        </div>
      `,
    },
  });
}

export async function sendSubscriptionChargedEmail(
  merchantId: string,
  subscription: {
    id: string;
    customerEmail: string;
    amount: string;
    currency: string;
    invoiceId?: string;
    sendEmail?: boolean; // Opt-in flag
  }
): Promise<void> {
  // Only send if explicitly opted in
  if (!subscription.sendEmail) {
    return;
  }

  const merchant = await storage.getMerchant(merchantId);
  const merchantProfile = merchant?.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
  const invoiceUrl = subscription.invoiceId
    ? `${BASE_URL}/invoice/${subscription.invoiceId}`
    : null;

  await sendTransactionalEmail({
    merchantId,
    eventType: "subscription.charged",
    to: subscription.customerEmail,
    payload: {
      subject: `Subscription Payment - ${merchantName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Subscription Payment Processed</h2>
          <p>Your subscription payment has been processed.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Amount:</strong> ${esc(String(subscription.amount))} ${esc(String(subscription.currency))}</p>
          </div>
          ${invoiceUrl ? `<p><a href="${invoiceUrl}">View Invoice</a></p>` : ""}
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from ${esc(String(merchantName))} via Railor Pay.
          </p>
        </div>
      `,
    },
  });
}

export async function sendSubscriptionActivatedEmail(
  merchantId: string,
  subscription: {
    id: string;
    customerEmail: string;
    amount: string;
    currency: string;
    interval: string;
    sendEmail?: boolean; // Opt-in flag
  }
): Promise<void> {
  // Only send if explicitly opted in
  if (!subscription.sendEmail) {
    return;
  }

  const merchant = await storage.getMerchant(merchantId);
  const merchantProfile = merchant?.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
  const customerPortalUrl = `${BASE_URL}/customer`;

  await sendTransactionalEmail({
    merchantId,
    eventType: "subscription.created",
    to: subscription.customerEmail,
    payload: {
      subject: `Subscription Activated - ${merchantName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Subscription Activated</h2>
          <p>Your subscription has been successfully activated.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Amount:</strong> ${esc(String(subscription.amount))} ${esc(String(subscription.currency))}</p>
            <p><strong>Interval:</strong> ${esc(String(subscription.interval))}</p>
          </div>
          <p><a href="${customerPortalUrl}">Manage Subscription</a></p>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from ${esc(String(merchantName))} via Railor Pay.
          </p>
        </div>
      `,
    },
  });
}

export async function sendPremiumActivatedEmail(
  merchantId: string,
  premium: {
    expiresAt: Date;
    currency: string;
  }
): Promise<void> {
  // Premium activation emails are ALWAYS sent (no opt-in needed)
  const merchant = await storage.getMerchant(merchantId);
  if (!merchant) return;

  const user = await storage.getUser(merchant.userId);
  if (!user || !user.email) return;

  const merchantProfile = merchant.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant.name || "Merchant";
  const dashboardUrl = `${BASE_URL}/dashboard/premium`;

  await sendTransactionalEmail({
    merchantId,
    eventType: "premium.activated",
    to: user.email,
    payload: {
      subject: `Premium Activated - Railor Pay`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>🎉 Premium Activated!</h2>
          <p>Your Railor Pay Premium subscription has been successfully activated.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Merchant:</strong> ${esc(String(merchantName))}</p>
            <p><strong>Renewal Date:</strong> ${new Date(premium.expiresAt).toLocaleDateString()}</p>
            <p><strong>Currency:</strong> ${esc(String(premium.currency))}</p>
          </div>
          <p><strong>Premium Benefits:</strong></p>
          <ul>
            <li>Premium QR branding (merchant logo in center)</li>
            <li>Experimental UPI/MOA access</li>
            <li>Premium analytics dashboard</li>

            <li>Priority support</li>
            <li>Email notifications (up to 5 recipients)</li>
          </ul>
          <p><a href="${dashboardUrl}" style="display: inline-block; background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; margin-top: 20px;">Manage Premium</a></p>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from Railor Pay.
          </p>
        </div>
      `,
      text: `Premium Activated\n\nYour Railor Pay Premium subscription has been successfully activated.\n\nMerchant: ${merchantName}\nRenewal Date: ${new Date(premium.expiresAt).toLocaleDateString()}\nCurrency: ${premium.currency}\n\nManage Premium: ${dashboardUrl}`,
    },
  });
}

export async function sendPaymentFailedEmail(
  merchantId: string,
  payment: {
    id: string;
    amount: string;
    currency: string;
    reason?: string;
  }
): Promise<void> {
  // Payment failed emails are ALWAYS sent (no opt-in needed)
  const merchant = await storage.getMerchant(merchantId);
  if (!merchant) return;
  
  const user = await storage.getUser(merchant.userId);
  if (!user || !user.email) return;
  
  const merchantProfile = merchant.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;
  
  const merchantName = merchantProfile?.businessName || merchant.name || "Merchant";
  
  await sendTransactionalEmail({
    merchantId,
    eventType: "payment.failed",
    to: user.email,
    payload: {
      subject: `Payment Failed - ${merchantName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Payment Failed</h2>
          <p>A payment has failed in your Railor Pay account.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Payment ID:</strong> ${esc(String(payment.id))}</p>
            <p><strong>Amount:</strong> ${esc(String(payment.amount))} ${esc(String(payment.currency))}</p>
            ${payment.reason ? `<p><strong>Reason:</strong> ${esc(String(payment.reason))}</p>` : ""}
          </div>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from Railor Pay.
          </p>
        </div>
      `,
      text: `Payment Failed\n\nA payment has failed in your Railor Pay account.\n\nPayment ID: ${payment.id}\nAmount: ${payment.amount} ${payment.currency}${payment.reason ? `\nReason: ${payment.reason}` : ""}`,
    },
  });
}

export async function sendPremiumExpiredEmail(
  merchantId: string
): Promise<void> {
  // Premium expired emails are ALWAYS sent (no opt-in needed)
  const merchant = await storage.getMerchant(merchantId);
  if (!merchant) return;

  const user = await storage.getUser(merchant.userId);
  if (!user || !user.email) return;

  const merchantProfile = merchant.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant.name || "Merchant";
  const pricingUrl = `${BASE_URL}/pricing`;

  await sendTransactionalEmail({
    merchantId,
    eventType: "premium.activated", // Reuse event type
    to: user.email,
    payload: {
      subject: `Premium Expired - Railor Pay`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Premium Subscription Expired</h2>
          <p>Your Railor Pay Premium subscription has expired.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Merchant:</strong> ${esc(String(merchantName))}</p>
            <p>Your account has been reverted to the Free plan. Premium features are no longer available.</p>
          </div>
          <p><strong>What happens now:</strong></p>
          <ul>
            <li>QR codes will show Railor Pay logo in center (instead of your logo)</li>

            <li>Experimental UPI/MOA access is disabled</li>
            <li>Premium analytics dashboard is no longer accessible</li>
            <li>Email notifications are disabled</li>
          </ul>
          <p>To reactivate Premium and continue enjoying these benefits, please renew your subscription.</p>
          <p><a href="${pricingUrl}" style="display: inline-block; background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; margin-top: 20px;">Renew Premium</a></p>
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from Railor Pay.
          </p>
        </div>
      `,
      text: `Premium Subscription Expired\n\nYour Railor Pay Premium subscription has expired.\n\nMerchant: ${merchantName}\n\nYour account has been reverted to the Free plan. Premium features are no longer available.\n\nRenew Premium: ${pricingUrl}`,
    },
  });
}

/**
 * Send payment link email to customer
 * Called when merchant creates a payment link and opts in to send the link to customer
 */
export async function sendPaymentLinkEmail(
  merchantId: string,
  payment: {
    id: string;
    amount: string;
    currency: string;
    customerEmail: string;
    description?: string;
    sendEmail?: boolean; // Opt-in flag
  }
): Promise<void> {
  // Only send if explicitly opted in
  if (!payment.sendEmail) {
    console.log(`[Email] ⏭️  Skipping payment link email for payment ${payment.id} - sendEmail flag is ${payment.sendEmail}`);
    return;
  }

  console.log(`[Email] 📧 Attempting to send payment link email for payment ${payment.id} to ${payment.customerEmail}`);

  const merchant = await storage.getMerchant(merchantId);
  const merchantProfile = merchant?.walletAddress
    ? await storage.getMerchantProfile(merchant.walletAddress)
    : null;

  const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
  const checkoutUrl = `${BASE_URL}/checkout/${payment.id}`;

  await sendTransactionalEmail({
    merchantId,
    eventType: "invoice.sent",
    to: payment.customerEmail,
    payload: {
      subject: `Invoice from ${merchantName} - ${payment.amount} ${payment.currency}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 30px;">
            <h1 style="color: #1a1a1a; font-size: 24px; margin: 0;">Payment Request</h1>
          </div>
          
          <p style="color: #333; font-size: 16px; line-height: 1.5;">Hello,</p>
          <p style="color: #333; font-size: 16px; line-height: 1.5;"><strong>${esc(String(merchantName))}</strong> has sent you an invoice.</p>
          
          <div style="background: #f8f9fa; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e9ecef;">
            <p style="font-size: 32px; font-weight: bold; margin: 0 0 8px 0; color: #1a1a1a; text-align: center;">
              ${esc(String(payment.amount))} ${esc(String(payment.currency))}
            </p>
            ${payment.description ? `<p style="color: #666; margin: 8px 0 0 0; text-align: center; font-size: 14px;">${esc(String(payment.description))}</p>` : ""}
          </div>
          
          <div style="text-align: center; margin: 32px 0;">
            <a href="${checkoutUrl}" style="display: inline-block; background-color: #5469d4; color: #ffffff; padding: 16px 40px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px;">
              Complete Payment
            </a>
          </div>
          
          <p style="color: #666; font-size: 14px; line-height: 1.5;">
            This is a secure payment link. Your payment will be processed safely through Railor Pay.
          </p>
          
          <hr style="border: none; border-top: 1px solid #e9ecef; margin: 32px 0;">
          
          <div style="color: #999; font-size: 12px; text-align: center; line-height: 1.5;">
            <p style="margin: 0 0 8px 0;">This email was sent by ${esc(String(merchantName))} via Railor Pay.</p>
            <p style="margin: 0 0 8px 0;">If you did not request this payment, you can safely ignore this email.</p>
            <p style="margin: 0;">Railor Pay • Secure Crypto Payments</p>
          </div>
        </body>
        </html>
      `,
      text: `Payment Request from ${merchantName}\n\nHello,\n\n${merchantName} has sent you an invoice for ${payment.amount} ${payment.currency}.\n\n${payment.description ? `Description: ${payment.description}\n\n` : ""}Complete your payment: ${checkoutUrl}\n\nThis is a secure payment link processed by Railor Pay.\n\nIf you did not request this payment, you can safely ignore this email.`,
    },
  });
}

