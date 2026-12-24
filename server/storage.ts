import { sql, eq, desc, and, isNull, gte } from "drizzle-orm";
import { db } from "./db.js";
import { randomBytes } from "crypto";
import {
  users,
  merchants,
  payments,
  invoices,
  webhookEndpoints,
  webhookEvents,
  treasuryBalances,
  refunds,
  webhookSubscriptions,
  merchantBadges,
  paymentProofs,
  merchantProfiles,
  businessWalletAddresses,
  qrCodes,
  businessNameChangeRequests,
  adminUsers,
  adminAuditLogs,
  globalConfig,
  blocklist,
  type User,
  type InsertUser,
  type Merchant,
  type InsertMerchant,
  type Payment,
  type InsertPayment,
  type Invoice,
  type InsertInvoice,
  type WebhookEndpoint,
  type InsertWebhookEndpoint,
  type WebhookEvent,
  type InsertWebhookEvent,
  type TreasuryBalance,
  type InsertTreasuryBalance,
  type Refund,
  type InsertRefund,
  type WebhookSubscription,
  type InsertWebhookSubscription,
  type MerchantBadge,
  type InsertMerchantBadge,
  type PaymentProof,
  type InsertPaymentProof,
  type MerchantProfile,
  type InsertMerchantProfile,
  type BusinessWalletAddress,
  type InsertBusinessWalletAddress,
  type QRCode,
  type InsertQRCode,
  type BusinessNameChangeRequest,
  type InsertBusinessNameChangeRequest,
  type AdminUser,
  type InsertAdminUser,
  type AdminAuditLog,
  type InsertAdminAuditLog,
  type GlobalConfig,
  type InsertGlobalConfig,
  type BlocklistEntry,
  type InsertBlocklistEntry,
  type Notification,
  type InsertNotification,
  notifications,
  inviteCodes,
  type InviteCode,
  type InsertInviteCode,
} from "../shared/schema.js";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getMerchant(id: string): Promise<Merchant | undefined>;
  getMerchantByUserId(userId: string): Promise<Merchant | undefined>;
  createMerchant(merchant: InsertMerchant): Promise<Merchant>;
  updateMerchant(id: string, updates: Partial<Merchant>): Promise<Merchant | undefined>;
  updateMerchantReferralStats(id: string, referralCount: number, referralTier: string): Promise<Merchant | undefined>;

  getPayments(merchantId: string, limit?: number, offset?: number): Promise<Payment[]>;
  countLivePayments(merchantId: string): Promise<number>;
  getPayment(id: string): Promise<Payment | undefined>;
  createPayment(payment: InsertPayment): Promise<Payment>;
  updatePayment(id: string, updates: Partial<Payment>): Promise<Payment | undefined>;

  getInvoices(merchantId: string): Promise<Invoice[]>;
  getInvoice(id: string): Promise<Invoice | undefined>;
  createInvoice(invoice: InsertInvoice): Promise<Invoice>;
  updateInvoice(id: string, updates: Partial<Invoice>): Promise<Invoice | undefined>;

  getWebhookEndpoints(merchantId: string): Promise<WebhookEndpoint[]>;
  createWebhookEndpoint(endpoint: InsertWebhookEndpoint): Promise<WebhookEndpoint>;

  getWebhookEvents(merchantId: string): Promise<WebhookEvent[]>;
  createWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent>;
  updateWebhookEvent(id: string, updates: Partial<WebhookEvent>): Promise<WebhookEvent | undefined>;

  getTreasuryBalances(merchantId: string): Promise<TreasuryBalance[]>;
  getTreasuryBalance(merchantId: string, currency: string): Promise<TreasuryBalance | undefined>;
  createTreasuryBalance(balance: InsertTreasuryBalance): Promise<TreasuryBalance>;
  updateTreasuryBalance(id: string, updates: Partial<TreasuryBalance>): Promise<TreasuryBalance | undefined>;

  // Invite codes
  getInviteCodeById(id: string): Promise<InviteCode | undefined>;
  getInviteCodeByHash(codeHash: string): Promise<InviteCode | undefined>;
  getInviteCodeByRawCode(rawCode: string): Promise<InviteCode | undefined>;
  createInviteCode(invite: InsertInviteCode): Promise<InviteCode>;
  updateInviteCode(id: string, updates: Partial<InviteCode>): Promise<InviteCode | undefined>;
  getUserInviteCodes(userId: string): Promise<InviteCode[]>;
  getAllInviteCodes(): Promise<InviteCode[]>;
  getUserInviteQuota(userId: string): Promise<{ used: number; remaining: number; weeklyAllowance: number }>;
  deleteInviteCode(id: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  protected checkDatabase(): void {
    if (!db) {
      throw new Error(
        "Database not configured. In demo mode, use public routes (/api/public/*) which use in-memory storage. " +
        "Full database routes require DATABASE_URL to be set."
      );
    }
  }

  async getUser(id: string): Promise<User | undefined> {
    this.checkDatabase();
    const [user] = await db!.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    this.checkDatabase();
    const [user] = await db!.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    this.checkDatabase();
    const [user] = await db!.insert(users).values(insertUser).returning();
    return user;
  }

  async getMerchant(id: string): Promise<Merchant | undefined> {
    this.checkDatabase();
    const [merchant] = await db!.select().from(merchants).where(eq(merchants.id, id));
    return merchant;
  }

  async getMerchantByUserId(userId: string): Promise<Merchant | undefined> {
    this.checkDatabase();
    // One person can own several businesses. Signing in opens the first one they made.
    const [merchant] = await db!.select().from(merchants).where(eq(merchants.userId, userId)).orderBy(merchants.createdAt, merchants.id).limit(1);
    return merchant;
  }

  async getMerchantByWalletAddress(walletAddress: string): Promise<Merchant | undefined> {
    this.checkDatabase();
    const [merchant] = await db!.select().from(merchants).where(eq(merchants.walletAddress, walletAddress.toLowerCase()));
    return merchant;
  }

  async createMerchant(insertMerchant: InsertMerchant): Promise<Merchant> {
    this.checkDatabase();
    const [merchant] = await db!.insert(merchants).values(insertMerchant).returning();
    return merchant;
  }

  async updateMerchant(id: string, updates: Partial<Merchant>): Promise<Merchant | undefined> {
    this.checkDatabase();
    const [merchant] = await db!.update(merchants).set(updates).where(eq(merchants.id, id)).returning();
    return merchant;
  }

  async updateMerchantReferralStats(id: string, referralCount: number, referralTier: string): Promise<Merchant | undefined> {
    this.checkDatabase();
    const [updated] = await db!.update(merchants)
      .set({ referralCount, referralTier })
      .where(eq(merchants.id, id))
      .returning();
    return updated;
  }

  /** Confirmed payments in real money. */
  async countLivePayments(merchantId: string): Promise<number> {
    this.checkDatabase();
    return db!.$count(payments, and(eq(payments.merchantId, merchantId), eq(payments.status, "confirmed"), eq(payments.isTest, false)));
  }

  async getPayments(merchantId: string, limit: number = 100, offset: number = 0): Promise<Payment[]> {
    this.checkDatabase();
    // Explicitly select columns to avoid issues with missing platform_fee column
    return await db!
      .select({
        id: payments.id,
        merchantId: payments.merchantId,
        amount: payments.amount,
        currency: payments.currency,
        settlementCurrency: payments.settlementCurrency,
        paymentAsset: payments.paymentAsset,
        paymentChainId: payments.paymentChainId,
        conversionPath: payments.conversionPath,
        estimatedFees: payments.estimatedFees,
        status: payments.status,
        description: payments.description,
        customerEmail: payments.customerEmail,
        payerWallet: payments.payerWallet,
        merchantWallet: payments.merchantWallet,
        txHash: payments.txHash,
        settlementTime: payments.settlementTime,
        metadata: payments.metadata,
        idempotencyKey: payments.idempotencyKey,
        isDemo: payments.isDemo,
        isTest: payments.isTest,
        expiresAt: payments.expiresAt,
        platformFee: payments.platformFee,
        netMerchantAmount: payments.netMerchantAmount,
        platformFeeWallet: payments.platformFeeWallet,
        projectId: payments.projectId,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .where(eq(payments.merchantId, merchantId))
      .orderBy(desc(payments.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async getPayment(id: string): Promise<Payment | undefined> {
    this.checkDatabase();
    // Explicitly select columns to avoid issues with missing platform_fee column
    const [payment] = await db!
      .select({
        id: payments.id,
        merchantId: payments.merchantId,
        amount: payments.amount,
        currency: payments.currency,
        settlementCurrency: payments.settlementCurrency,
        paymentAsset: payments.paymentAsset,
        paymentChainId: payments.paymentChainId,
        conversionPath: payments.conversionPath,
        estimatedFees: payments.estimatedFees,
        status: payments.status,
        description: payments.description,
        customerEmail: payments.customerEmail,
        payerWallet: payments.payerWallet,
        merchantWallet: payments.merchantWallet,
        txHash: payments.txHash,
        settlementTime: payments.settlementTime,
        metadata: payments.metadata,
        idempotencyKey: payments.idempotencyKey,
        isDemo: payments.isDemo,
        isTest: payments.isTest,
        expiresAt: payments.expiresAt,
        platformFee: payments.platformFee,
        netMerchantAmount: payments.netMerchantAmount,
        platformFeeWallet: payments.platformFeeWallet,
        projectId: payments.projectId,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .where(eq(payments.id, id));
    return payment;
  }

  async createPayment(insertPayment: InsertPayment): Promise<Payment> {
    this.checkDatabase();
    // Use .returning() with only the ID to avoid selecting missing platform_fee column
    const [inserted] = await db!.insert(payments).values(insertPayment).returning({ id: payments.id });
    if (!inserted) {
      throw new Error("Failed to create payment");
    }
    // Get the full payment with explicit column selection
    const [payment] = await db!
      .select({
        id: payments.id,
        merchantId: payments.merchantId,
        amount: payments.amount,
        currency: payments.currency,
        settlementCurrency: payments.settlementCurrency,
        paymentAsset: payments.paymentAsset,
        paymentChainId: payments.paymentChainId,
        conversionPath: payments.conversionPath,
        estimatedFees: payments.estimatedFees,
        status: payments.status,
        description: payments.description,
        customerEmail: payments.customerEmail,
        payerWallet: payments.payerWallet,
        merchantWallet: payments.merchantWallet,
        txHash: payments.txHash,
        settlementTime: payments.settlementTime,
        metadata: payments.metadata,
        idempotencyKey: payments.idempotencyKey,
        isDemo: payments.isDemo,
        isTest: payments.isTest,
        expiresAt: payments.expiresAt,
        platformFee: payments.platformFee,
        netMerchantAmount: payments.netMerchantAmount,
        platformFeeWallet: payments.platformFeeWallet,
        projectId: payments.projectId,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .where(eq(payments.id, inserted.id))
      .limit(1);
    if (!payment) {
      throw new Error("Failed to retrieve created payment");
    }
    return payment;
  }

  async updatePayment(id: string, updates: Partial<Payment>): Promise<Payment | undefined> {
    this.checkDatabase();
    // Update payment, then select with explicit columns to avoid platform_fee column
    await db!.update(payments).set({ ...updates, updatedAt: new Date() }).where(eq(payments.id, id));
    // Get the updated payment with explicit column selection
    const [payment] = await db!
      .select({
        id: payments.id,
        merchantId: payments.merchantId,
        amount: payments.amount,
        currency: payments.currency,
        settlementCurrency: payments.settlementCurrency,
        paymentAsset: payments.paymentAsset,
        paymentChainId: payments.paymentChainId,
        conversionPath: payments.conversionPath,
        estimatedFees: payments.estimatedFees,
        status: payments.status,
        description: payments.description,
        customerEmail: payments.customerEmail,
        payerWallet: payments.payerWallet,
        merchantWallet: payments.merchantWallet,
        txHash: payments.txHash,
        settlementTime: payments.settlementTime,
        metadata: payments.metadata,
        idempotencyKey: payments.idempotencyKey,
        isDemo: payments.isDemo,
        isTest: payments.isTest,
        expiresAt: payments.expiresAt,
        platformFee: payments.platformFee,
        netMerchantAmount: payments.netMerchantAmount,
        platformFeeWallet: payments.platformFeeWallet,
        projectId: payments.projectId,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
      })
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);
    return payment;
  }

  async getInvoices(merchantId: string): Promise<Invoice[]> {
    this.checkDatabase();
    return await db!.select().from(invoices).where(eq(invoices.merchantId, merchantId)).orderBy(desc(invoices.createdAt));
  }

  async getInvoice(id: string): Promise<Invoice | undefined> {
    this.checkDatabase();
    const [invoice] = await db!.select().from(invoices).where(eq(invoices.id, id));
    return invoice;
  }

  async createInvoice(insertInvoice: InsertInvoice): Promise<Invoice> {
    this.checkDatabase();
    const [invoice] = await db!.insert(invoices).values(insertInvoice).returning();
    return invoice;
  }

  async updateInvoice(id: string, updates: Partial<Invoice>): Promise<Invoice | undefined> {
    this.checkDatabase();
    const [invoice] = await db!.update(invoices).set(updates).where(eq(invoices.id, id)).returning();
    return invoice;
  }

  async getWebhookEndpoints(merchantId: string): Promise<WebhookEndpoint[]> {
    this.checkDatabase();
    return await db!.select().from(webhookEndpoints).where(eq(webhookEndpoints.merchantId, merchantId));
  }

  async createWebhookEndpoint(insertEndpoint: InsertWebhookEndpoint): Promise<WebhookEndpoint> {
    this.checkDatabase();
    const [endpoint] = await db!.insert(webhookEndpoints).values(insertEndpoint).returning();
    return endpoint;
  }

  async getWebhookEvents(merchantId: string): Promise<WebhookEvent[]> {
    this.checkDatabase();
    const rows = await db!.select({ event: webhookEvents }).from(webhookEvents)
      .innerJoin(webhookSubscriptions, eq(webhookSubscriptions.id, webhookEvents.endpointId))
      .where(eq(webhookSubscriptions.merchantId, merchantId))
      .orderBy(desc(webhookEvents.createdAt)).limit(100);
    return rows.map(row => row.event);
  }

  async createWebhookEvent(insertEvent: InsertWebhookEvent): Promise<WebhookEvent> {
    this.checkDatabase();
    const [event] = await db!.insert(webhookEvents).values(insertEvent).returning();
    return event;
  }

  async updateWebhookEvent(id: string, updates: Partial<WebhookEvent>): Promise<WebhookEvent | undefined> {
    this.checkDatabase();
    const [event] = await db!.update(webhookEvents).set(updates).where(eq(webhookEvents.id, id)).returning();
    return event;
  }

  async getTreasuryBalances(merchantId: string): Promise<TreasuryBalance[]> {
    this.checkDatabase();
    return await db!.select().from(treasuryBalances).where(eq(treasuryBalances.merchantId, merchantId));
  }

  async getTreasuryBalance(merchantId: string, currency: string): Promise<TreasuryBalance | undefined> {
    this.checkDatabase();
    const [balance] = await db!.select().from(treasuryBalances).where(
      and(eq(treasuryBalances.merchantId, merchantId), eq(treasuryBalances.currency, currency))
    );
    return balance;
  }

  async createTreasuryBalance(insertBalance: InsertTreasuryBalance): Promise<TreasuryBalance> {
    this.checkDatabase();
    const [balance] = await db!.insert(treasuryBalances).values(insertBalance).returning();
    return balance;
  }

  async updateTreasuryBalance(id: string, updates: Partial<TreasuryBalance>): Promise<TreasuryBalance | undefined> {
    this.checkDatabase();
    const [balance] = await db!.update(treasuryBalances).set({ ...updates, updatedAt: new Date() }).where(eq(treasuryBalances.id, id)).returning();
    return balance;
  }

  // Invite code methods
  async getInviteCodeById(id: string): Promise<InviteCode | undefined> {
    this.checkDatabase();
    const [invite] = await db!.select().from(inviteCodes).where(eq(inviteCodes.id, id));
    return invite;
  }

  async getInviteCodeByHash(codeHash: string): Promise<InviteCode | undefined> {
    this.checkDatabase();
    const [invite] = await db!.select().from(inviteCodes).where(eq(inviteCodes.codeHash, codeHash));
    return invite;
  }

  async getInviteCodeByRawCode(rawCode: string): Promise<InviteCode | undefined> {
    this.checkDatabase();
    // Hash the raw code and search by hash
    const { createHash } = await import("crypto");
    const codeHash = createHash("sha256").update(rawCode.toUpperCase()).digest("hex");
    return this.getInviteCodeByHash(codeHash);
  }

  async createInviteCode(invite: InsertInviteCode): Promise<InviteCode> {
    this.checkDatabase();
    const [created] = await db!.insert(inviteCodes).values(invite).returning();
    return created;
  }

  async updateInviteCode(id: string, updates: Partial<InviteCode>): Promise<InviteCode | undefined> {
    this.checkDatabase();
    const [updated] = await db!
      .update(inviteCodes)
      .set(updates)
      .where(eq(inviteCodes.id, id))
      .returning();
    return updated;
  }

  async getUserInviteCodes(userId: string): Promise<InviteCode[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(inviteCodes)
      .where(eq(inviteCodes.createdByUserId, userId))
      .orderBy(desc(inviteCodes.createdAt));
  }

  async getAllInviteCodes(): Promise<InviteCode[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(inviteCodes)
      .orderBy(desc(inviteCodes.createdAt));
  }

  async getUserInviteQuota(userId: string): Promise<{ used: number; remaining: number; weeklyAllowance: number }> {
    this.checkDatabase();
    const weeklyAllowance = 5;

    // Get all user-generated invite codes created in the last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const userInvites = await db!
      .select()
      .from(inviteCodes)
      .where(
        and(
          eq(inviteCodes.createdByUserId, userId),
          gte(inviteCodes.createdAt, sevenDaysAgo)
        )
      );

    const used = userInvites.length;
    const remaining = Math.max(0, weeklyAllowance - used);

    return { used, remaining, weeklyAllowance };
  }

  async deleteInviteCode(id: string): Promise<boolean> {
    this.checkDatabase();
    await db!.delete(inviteCodes).where(eq(inviteCodes.id, id));
    return true;
  }
}

// Legacy non-null unique database field. Never accepted as a credential.
export function legacyMerchantReference(): string {
  return `inactive_${randomBytes(24).toString("hex")}`;
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("hex")}`;
}

// Extended storage with refunds and webhook subscriptions
export class ExtendedStorage extends DatabaseStorage {
  async createRefund(insertRefund: InsertRefund): Promise<Refund> {
    this.checkDatabase();
    const [refund] = await db!.insert(refunds).values(insertRefund).returning();
    return refund;
  }

  async getRefund(id: string): Promise<Refund | undefined> {
    this.checkDatabase();
    const [refund] = await db!.select().from(refunds).where(eq(refunds.id, id));
    return refund;
  }

  async getRefundsByPayment(paymentId: string): Promise<Refund[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(refunds)
      .where(eq(refunds.paymentId, paymentId))
      .orderBy(desc(refunds.createdAt));
  }

  async updateRefund(id: string, updates: Partial<Refund>): Promise<Refund | undefined> {
    this.checkDatabase();
    const [refund] = await db!
      .update(refunds)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(refunds.id, id))
      .returning();
    return refund;
  }

  async createWebhookSubscription(
    insertSubscription: InsertWebhookSubscription
  ): Promise<WebhookSubscription> {
    this.checkDatabase();
    const [subscription] = await db!
      .insert(webhookSubscriptions)
      .values(insertSubscription)
      .returning();
    return subscription;
  }

  async getWebhookSubscriptions(merchantId: string): Promise<WebhookSubscription[]> {
    this.checkDatabase();
    // Only select active subscriptions by default for better performance
    return await db!
      .select()
      .from(webhookSubscriptions)
      .where(eq(webhookSubscriptions.merchantId, merchantId))
      .orderBy(webhookSubscriptions.createdAt); // Consistent ordering
  }

  async getWebhookSubscription(id: string): Promise<WebhookSubscription | undefined> {
    this.checkDatabase();
    const [subscription] = await db!
      .select()
      .from(webhookSubscriptions)
      .where(eq(webhookSubscriptions.id, id));
    return subscription;
  }

  async updateWebhookSubscription(
    id: string,
    updates: Partial<WebhookSubscription>
  ): Promise<WebhookSubscription | undefined> {
    this.checkDatabase();
    const [subscription] = await db!
      .update(webhookSubscriptions)
      .set(updates)
      .where(eq(webhookSubscriptions.id, id))
      .returning();
    return subscription;
  }

  async deleteWebhookSubscription(id: string): Promise<boolean> {
    this.checkDatabase();
    await db!.delete(webhookSubscriptions).where(eq(webhookSubscriptions.id, id));
    return true;
  }

  async getMerchantBadge(merchantId: string): Promise<MerchantBadge | undefined> {
    this.checkDatabase();
    const [badge] = await db!.select().from(merchantBadges).where(eq(merchantBadges.merchantId, merchantId));
    return badge;
  }

  async createMerchantBadge(insertBadge: InsertMerchantBadge): Promise<MerchantBadge> {
    this.checkDatabase();
    const [badge] = await db!.insert(merchantBadges).values(insertBadge).returning();
    return badge;
  }

  async updateMerchantBadge(merchantId: string, updates: Partial<MerchantBadge>): Promise<MerchantBadge | undefined> {
    this.checkDatabase();
    const [badge] = await db!.update(merchantBadges).set(updates).where(eq(merchantBadges.merchantId, merchantId)).returning();
    return badge;
  }

  async getPaymentProof(paymentId: string): Promise<PaymentProof | undefined> {
    this.checkDatabase();
    // Use limit(1) for better performance when we only need one result
    const [proof] = await db!
      .select()
      .from(paymentProofs)
      .where(eq(paymentProofs.paymentId, paymentId))
      .limit(1);
    return proof;
  }

  async getPaymentProofByInvoiceHash(invoiceHash: string): Promise<PaymentProof | undefined> {
    this.checkDatabase();
    const [proof] = await db!.select().from(paymentProofs).where(eq(paymentProofs.invoiceHash, invoiceHash));
    return proof;
  }

  async createPaymentProof(insertProof: InsertPaymentProof): Promise<PaymentProof> {
    this.checkDatabase();
    const [proof] = await db!.insert(paymentProofs).values(insertProof).returning();
    return proof;
  }

  async updatePaymentProof(id: string, updates: Partial<PaymentProof>): Promise<PaymentProof | undefined> {
    this.checkDatabase();
    const [proof] = await db!.update(paymentProofs).set(updates).where(eq(paymentProofs.id, id)).returning();
    return proof;
  }

  async getMerchantProfile(walletAddress: string): Promise<MerchantProfile | undefined> {
    this.checkDatabase();
    const [profile] = await db!
      .select()
      .from(merchantProfiles)
      .where(eq(merchantProfiles.walletAddress, walletAddress.toLowerCase()));
    return profile;
  }

  async upsertMerchantProfile(profile: InsertMerchantProfile): Promise<MerchantProfile> {
    this.checkDatabase();
    const normalizedWalletAddress = profile.walletAddress.toLowerCase();
    const existing = await this.getMerchantProfile(normalizedWalletAddress);

    if (existing) {
      const [result] = await db!
        .update(merchantProfiles)
        .set({
          businessName: profile.businessName,
          logoUrl: profile.logoUrl,
          country: profile.country,
          businessType: profile.businessType,
          defaultGasSponsorship: profile.defaultGasSponsorship !== undefined ? profile.defaultGasSponsorship : existing.defaultGasSponsorship,
          activatedAt: profile.activatedAt,
          addressLine1: profile.addressLine1 !== undefined ? profile.addressLine1 : existing.addressLine1,
          addressLine2: profile.addressLine2 !== undefined ? profile.addressLine2 : existing.addressLine2,
          city: profile.city !== undefined ? profile.city : existing.city,
          state: profile.state !== undefined ? profile.state : existing.state,
          postalCode: profile.postalCode !== undefined ? profile.postalCode : existing.postalCode,
          updatedAt: new Date(),
        })
        .where(eq(merchantProfiles.walletAddress, normalizedWalletAddress))
        .returning();
      return result;
    } else {
      const [result] = await db!
        .insert(merchantProfiles)
        .values({
          ...profile,
          walletAddress: normalizedWalletAddress,
          updatedAt: new Date(),
        })
        .returning();
      return result;
    }
  }

  // Business Wallet Addresses
  async getBusinessWalletAddresses(walletAddress: string): Promise<BusinessWalletAddress[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(businessWalletAddresses)
      .where(eq(businessWalletAddresses.walletAddress, walletAddress.toLowerCase()))
      .orderBy(desc(businessWalletAddresses.createdAt));
  }

  async createBusinessWalletAddress(insertWallet: InsertBusinessWalletAddress): Promise<BusinessWalletAddress> {
    this.checkDatabase();
    // Check if we already have 2 wallet addresses
    const existing = await this.getBusinessWalletAddresses(insertWallet.walletAddress);
    if (existing.length >= 2) {
      throw new Error("Maximum of 2 wallet addresses allowed");
    }

    // Validate wallet address format
    const walletRegex = /^0x[a-fA-F0-9]{40}$/;
    if (!walletRegex.test(insertWallet.paymentWalletAddress)) {
      throw new Error("Invalid wallet address format");
    }

    // Check for duplicates
    const duplicate = existing.find(
      (w) => w.paymentWalletAddress.toLowerCase() === insertWallet.paymentWalletAddress.toLowerCase()
    );
    if (duplicate) {
      throw new Error("This wallet address is already added");
    }

    const [wallet] = await db!
      .insert(businessWalletAddresses)
      .values({
        ...insertWallet,
        walletAddress: insertWallet.walletAddress.toLowerCase(),
        paymentWalletAddress: insertWallet.paymentWalletAddress.toLowerCase(),
      })
      .returning();
    return wallet;
  }

  async deleteBusinessWalletAddress(id: string, walletAddress: string): Promise<boolean> {
    this.checkDatabase();
    const [deleted] = await db!
      .delete(businessWalletAddresses)
      .where(
        and(
          eq(businessWalletAddresses.id, id),
          eq(businessWalletAddresses.walletAddress, walletAddress.toLowerCase())
        )
      )
      .returning();
    return !!deleted;
  }

  async getQRCodes(merchantId: string): Promise<QRCode[]> {
    this.checkDatabase();
    const rows=await db!.select({code:qrCodes,route:globalConfig.value})
      .from(qrCodes).leftJoin(globalConfig,eq(globalConfig.key,sql`'qr-settlement:' || ${qrCodes.id}`))
      .where(eq(qrCodes.merchantId,merchantId)).orderBy(desc(qrCodes.createdAt));
    return rows.map(({code,route})=>({...code,destination:route?JSON.parse(route).destination:"USDC"}));
  }

  async getQRCode(id: string): Promise<QRCode | undefined> {
    this.checkDatabase();
    const [qrCode] = await db!.select().from(qrCodes).where(eq(qrCodes.id, id));
    return qrCode;
  }

  async createQRCode(insertQRCode: InsertQRCode, route?:{destination:string;solanaWallet?:string}): Promise<QRCode> {
    this.checkDatabase();
    return db!.transaction(async tx=>{
      const [qrCode]=await tx.insert(qrCodes).values(insertQRCode).returning();
      if(route) await tx.insert(globalConfig).values({key:"qr-settlement:"+qrCode.id,value:JSON.stringify(route)});
      return qrCode;
    });
  }

  // Business Name Change Requests
  async createBusinessNameChangeRequest(insertRequest: InsertBusinessNameChangeRequest): Promise<BusinessNameChangeRequest> {
    this.checkDatabase();
    const [request] = await db!.insert(businessNameChangeRequests).values(insertRequest).returning();
    return request;
  }

  async getBusinessNameChangeRequests(merchantId: string): Promise<BusinessNameChangeRequest[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(businessNameChangeRequests)
      .where(eq(businessNameChangeRequests.merchantId, merchantId))
      .orderBy(desc(businessNameChangeRequests.createdAt));
  }

  async getAllBusinessNameChangeRequests(status?: "pending" | "approved" | "rejected"): Promise<BusinessNameChangeRequest[]> {
    this.checkDatabase();
    if (status) {
      return await db!
        .select()
        .from(businessNameChangeRequests)
        .where(eq(businessNameChangeRequests.status, status))
        .orderBy(desc(businessNameChangeRequests.createdAt));
    }
    return await db!
      .select()
      .from(businessNameChangeRequests)
      .orderBy(desc(businessNameChangeRequests.createdAt));
  }

  async getBusinessNameChangeRequest(id: string): Promise<BusinessNameChangeRequest | undefined> {
    this.checkDatabase();
    const [request] = await db!
      .select()
      .from(businessNameChangeRequests)
      .where(eq(businessNameChangeRequests.id, id));
    return request;
  }

  async updateBusinessNameChangeRequest(id: string, updates: Partial<BusinessNameChangeRequest>): Promise<BusinessNameChangeRequest | undefined> {
    this.checkDatabase();
    const [request] = await db!
      .update(businessNameChangeRequests)
      .set(updates)
      .where(eq(businessNameChangeRequests.id, id))
      .returning();
    return request;
  }

  // Admin Users
  async getAdminUser(id: string): Promise<AdminUser | undefined> {
    this.checkDatabase();
    const [admin] = await db!.select().from(adminUsers).where(eq(adminUsers.id, id));
    return admin;
  }

  async getAdminUserByEmail(email: string): Promise<AdminUser | undefined> {
    this.checkDatabase();
    const [admin] = await db!.select().from(adminUsers).where(eq(adminUsers.email, email));
    return admin;
  }

  async getAdminUserByWalletAddress(walletAddress: string): Promise<AdminUser | undefined> {
    this.checkDatabase();
    const [admin] = await db!
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.walletAddress, walletAddress.toLowerCase()));
    return admin;
  }

  async getAllAdminUsers(): Promise<AdminUser[]> {
    this.checkDatabase();
    return await db!.select().from(adminUsers).orderBy(desc(adminUsers.createdAt));
  }

  async createAdminUser(insertAdmin: InsertAdminUser): Promise<AdminUser> {
    this.checkDatabase();
    const [admin] = await db!.insert(adminUsers).values(insertAdmin).returning();
    return admin;
  }

  // Admin Audit Logs
  async createAuditLog(insertLog: InsertAdminAuditLog): Promise<AdminAuditLog> {
    this.checkDatabase();
    const [log] = await db!.insert(adminAuditLogs).values(insertLog).returning();
    return log;
  }

  async getAuditLogs(limit: number = 100): Promise<AdminAuditLog[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(adminAuditLogs)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(limit);
  }

  // Global Config
  async getGlobalConfig(key: string): Promise<GlobalConfig | undefined> {
    this.checkDatabase();
    const [config] = await db!.select().from(globalConfig).where(eq(globalConfig.key, key));
    return config;
  }

  async getAllGlobalConfig(): Promise<GlobalConfig[]> {
    this.checkDatabase();
    return await db!.select().from(globalConfig);
  }

  async upsertGlobalConfig(config: InsertGlobalConfig & { updatedBy?: string | null }): Promise<GlobalConfig> {
    this.checkDatabase();
    const existing = await this.getGlobalConfig(config.key);
    if (existing) {
      const [updated] = await db!
        .update(globalConfig)
        .set({
          value: config.value,
          description: config.description,
          updatedBy: config.updatedBy || null,
          updatedAt: new Date(),
        })
        .where(eq(globalConfig.key, config.key))
        .returning();
      return updated!;
    } else {
      const [created] = await db!.insert(globalConfig).values({
        ...config,
        updatedBy: config.updatedBy || null,
      }).returning();
      return created;
    }
  }

  // Blocklist
  async getBlocklistEntry(type: string, value: string): Promise<BlocklistEntry | undefined> {
    this.checkDatabase();
    const [entry] = await db!
      .select()
      .from(blocklist)
      .where(
        and(eq(blocklist.type, type), eq(blocklist.value, value.toLowerCase()))
      );
    return entry;
  }

  async getAllBlocklistEntries(): Promise<BlocklistEntry[]> {
    this.checkDatabase();
    return await db!.select().from(blocklist).orderBy(desc(blocklist.createdAt));
  }

  async createBlocklistEntry(insertEntry: InsertBlocklistEntry): Promise<BlocklistEntry> {
    this.checkDatabase();
    const [entry] = await db!.insert(blocklist).values({
      ...insertEntry,
      value: insertEntry.value.toLowerCase(),
    }).returning();
    return entry;
  }

  async deleteBlocklistEntry(id: string): Promise<void> {
    this.checkDatabase();
    await db!.delete(blocklist).where(eq(blocklist.id, id));
  }

  // Notification methods
  async getNotifications(merchantId: string): Promise<Notification[]> {
    this.checkDatabase();
    return await db!
      .select()
      .from(notifications)
      .where(eq(notifications.merchantId, merchantId))
      .orderBy(desc(notifications.createdAt));
  }

  async getUnreadNotificationsCount(merchantId: string): Promise<number> {
    this.checkDatabase();
    const result = await db!
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.merchantId, merchantId),
          eq(notifications.read, false)
        )
      );
    return result.length;
  }

  async createNotification(insertNotification: InsertNotification): Promise<Notification> {
    this.checkDatabase();
    const [notification] = await db!.insert(notifications).values(insertNotification).returning();
    return notification;
  }

  async markNotificationAsRead(id: string, merchantId: string): Promise<Notification | undefined> {
    this.checkDatabase();
    const [notification] = await db!
      .update(notifications)
      .set({ read: true })
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.merchantId, merchantId)
        )
      )
      .returning();
    return notification;
  }

  async markAllNotificationsAsRead(merchantId: string): Promise<void> {
    this.checkDatabase();
    await db!
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.merchantId, merchantId));
  }

  async clearAllNotifications(merchantId: string): Promise<void> {
    this.checkDatabase();
    await db!.delete(notifications).where(eq(notifications.merchantId, merchantId));
  }

  async deleteNotification(id: string, merchantId: string): Promise<boolean> {
    this.checkDatabase();
    const result = await db!
      .delete(notifications)
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.merchantId, merchantId)
        )
      )
      .returning();
    return result.length > 0;
  }
}

export const storage = new ExtendedStorage();
