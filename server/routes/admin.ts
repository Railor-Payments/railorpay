import { authorized, prune, report, saveSample, startExperiment } from "../aeo.js";
import { countReferral } from "../aeoReferral.js";
import { engines } from "../../shared/aeo/metrics.js";
import { publicOrigin } from "../lib/publicOrigin.js";
/**
 * Admin Portal Routes
 * Handles admin authentication and management
 */

import { Express, Request, Response } from "express";
import { z } from "zod";
import { createHash, randomBytes } from "crypto";
import { verifyMessage, type Hex } from "viem";
import { storage } from "../storage.js";
import { hashPassword, verifyPassword } from "../routes.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { eq, and, or, desc, sql } from "drizzle-orm";
import { merchants, payments, webhookSubscriptions, qrCodes, businessNameChangeRequests, blocklist, merchantBadges, adminUsers, inviteCodes, emailConfig, emailLogs, notifications, users } from "../../shared/schema.js";
import { db, requireDb } from "../db.js";

// Admin authentication middleware
async function requireAdmin(req: Request, res: Response, next: any) {
  if (!req.session?.adminId) {
    return res.status(401).json({ error: "Admin authentication required" });
  }
  // Load admin user and attach to request
  const admin = await storage.getAdminUser(req.session.adminId);
  if (!admin || !admin.active) {
    return res.status(401).json({ error: "Admin authentication required" });
  }
  (req as any).admin = admin;
  next();
}

// Super admin only
async function requireSuperAdmin(req: Request, res: Response, next: any) {
  if (!req.session?.adminId) {
    return res.status(401).json({ error: "Admin authentication required" });
  }
  const admin = await storage.getAdminUser(req.session.adminId);
  if (!admin || !admin.active || admin.role !== "SUPER_ADMIN") {
    return res.status(403).json({ error: "Super admin access required" });
  }
  (req as any).admin = admin;
  next();
}

const walletAddress = z.string().regex(/^0x[0-9a-f]{40}$/i);

declare module "express-session" {
  interface SessionData {
    adminWalletChallenge?: { address: string; message: string; expiresAt: number };
  }
}

const adminLoginSchema = z.object({
  email: z.string().email("Invalid email").optional(),
  password: z.string().optional(),
  address: walletAddress.optional(),
  signature: z.string().regex(/^0x[0-9a-f]{130}$/i).optional(),
});

const updateMerchantSchema = z.object({
  active: z.boolean().optional(),
});

const updateConfigSchema = z.object({
  value: z.string(),
  description: z.string().optional(),
});

const blocklistEntrySchema = z.object({
  type: z.enum(["wallet", "merchant", "email"]),
  value: z.string().min(1),
  reason: z.string().optional(),
});

export function registerAdminRoutes(app: Express) {
  app.post("/api/aeo/referral",rateLimit,async (req,res)=>{
    if(req.is("application/json") && !req.session.userId && engines.includes(req.body?.engine)) {
      await countReferral(req,req.body.engine);
    }
    res.sendStatus(204);
  });
  app.get("/api/admin/aeo",requireAdmin,async (_req,res)=>{
    try { await prune(); res.set("Cache-Control","private, no-store").json(await report()); }
    catch {res.sendStatus(503)}
  });
  app.post("/api/admin/aeo",requireAdmin,async (req,res)=>{
    if(!req.is("application/json") || req.get("x-aeo")!=="review") return res.sendStatus(403);
    try {
      if(req.body?.action==="start") await startExperiment();
      else if(!await saveSample(req.body)) return res.sendStatus(400);
      res.sendStatus(204);
    } catch {res.sendStatus(503)}
  });
  app.post("/api/internal/aeo",async (req,res)=>{
    if(!authorized(req.get("authorization"))) return res.sendStatus(401);
    try {await prune(); res.sendStatus(await saveSample(req.body,true)?204:400)}
    catch {res.sendStatus(503)}
  });
  app.post("/api/admin/login/challenge", rateLimit, (req, res) => {
    const parsed = walletAddress.safeParse(req.body?.address);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid wallet address" });

    const address = parsed.data.toLowerCase();
    const message = [
      "Sign in to the Railor Pay admin workspace.",
      publicOrigin(),
      `Wallet: ${address}`,
      `Nonce: ${randomBytes(32).toString("hex")}`,
    ].join("\n");
    req.session.adminWalletChallenge = { address, message, expiresAt: Date.now() + 5 * 60_000 };
    req.session.save(error => {
      if (error) return res.status(503).json({ error: "Could not start sign-in. Try again." });
      res.setHeader("Cache-Control", "no-store");
      res.json({ message });
    });
  });

  // Admin login (supports both email/password and wallet)
  app.post("/api/admin/login", rateLimit, async (req, res) => {
    try {
      const result = adminLoginSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { email, password, address, signature } = result.data;
      let admin;

      // Wallet-based login
      if (address) {
        const normalizedAddress = address.toLowerCase();
        const challenge = req.session.adminWalletChallenge;
        if (!challenge || challenge.address !== normalizedAddress || challenge.expiresAt < Date.now() || !signature) {
          return res.status(401).json({ error: "Request a new challenge and sign it with your admin wallet." });
        }
        delete req.session.adminWalletChallenge;
        await new Promise<void>((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
        const verified = await verifyMessage({ address: normalizedAddress as Hex, message: challenge.message, signature: signature as Hex }).catch(() => false);
        if (!verified) return res.status(401).json({ error: "The wallet signature could not be verified." });

        const walletEmail = `${normalizedAddress}@admin.wallet.local`;

        // Try to find by wallet address first
        admin = await storage.getAdminUserByWalletAddress(normalizedAddress);

        // Fallback to email lookup
        if (!admin) {
          admin = await storage.getAdminUserByEmail(walletEmail);
        }

        if (!admin || !admin.active) {
          return res.status(401).json({ error: "Admin wallet not authorized" });
        }

        // Verify wallet address matches
        if (admin.walletAddress?.toLowerCase() !== normalizedAddress) {
          return res.status(401).json({ error: "Wallet address mismatch" });
        }
      }
      // Email/password login
      else if (email && password) {
        admin = await storage.getAdminUserByEmail(email);

        if (!admin || !admin.active || admin.email.toLowerCase().endsWith("@admin.wallet.local")) {
          return res.status(401).json({ error: "Invalid credentials" });
        }

        const isValid = verifyPassword(password, admin.password);
        if (!isValid) {
          return res.status(401).json({ error: "Invalid credentials" });
        }
      } else {
        return res.status(400).json({ error: "Either email/password or wallet address required" });
      }

      // Update last login
      const dbInstance = requireDb();
      await dbInstance.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, admin.id));

      req.session.adminId = admin.id;
      (req as any).admin = admin;

      res.json({
        admin: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
          walletAddress: admin.walletAddress,
        },
      });
    } catch (error) {
      console.error("Admin login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  // Admin logout
  app.post("/api/admin/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Logout failed" });
      }
      res.json({ success: true });
    });
  });

  // Get current admin
  app.get("/api/admin/me", requireAdmin, async (req, res) => {
    const admin = await storage.getAdminUser(req.session.adminId!);
    if (!admin) {
      return res.status(401).json({ error: "Admin not found" });
    }
    res.json({
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    });
  });

  // ========== MERCHANT MANAGEMENT ==========

  // Get all merchants
  app.get("/api/admin/merchants", requireAdmin, async (req, res) => {
    try {
      // Join merchants with users to get email
      const allMerchants = await db
        .select({
          // Merchant fields
          id: merchants.id,
          userId: merchants.userId,
          name: merchants.name,
          walletAddress: merchants.walletAddress,
          logoUrl: merchants.logoUrl,
          status: merchants.status,
          isPremium: merchants.isPremium,
          premiumStatus: merchants.premiumStatus,
          premiumPlan: merchants.premiumPlan,
          premiumCurrency: merchants.premiumCurrency,
          premiumStartedAt: merchants.premiumStartedAt,
          premiumExpiresAt: merchants.premiumExpiresAt,
          premiumSubscriptionId: merchants.premiumSubscriptionId,
          premiumPaymentLinkId: merchants.premiumPaymentLinkId,
          premiumLastVerifiedAt: merchants.premiumLastVerifiedAt,
          premiumCustomerEmail: merchants.premiumCustomerEmail,
          premiumTxHashLast: merchants.premiumTxHashLast,
          emailEnabled: merchants.emailEnabled,
          emailRecipientsUsed: merchants.emailRecipientsUsed,
          emailRecipients: merchants.emailRecipients,
          emailPlanLimit: merchants.emailPlanLimit,
          referralCount: merchants.referralCount,
          referralTier: merchants.referralTier,
          createdAt: merchants.createdAt,
          // User email
          email: users.email,
        })
        .from(merchants)
        .leftJoin(users, eq(merchants.userId, users.id))
        .orderBy(desc(merchants.createdAt));
      
      // Compute active status for each merchant
      const { isMerchantVerified } = await import("../services/merchantVerification.js");
      const merchantsWithStatus = await Promise.all(
        allMerchants.map(async (merchant) => {
          let isActive = false;
          
          // If merchant status is "verified", they're active (skip expensive checks)
          if (merchant.status === "verified") {
            isActive = true;
          } else if (merchant.walletAddress) {
            // Check if merchant has wallet address
            try {
              // Check business activation
              const profile = await storage.getMerchantProfile(merchant.walletAddress);
              const walletAddresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);
              
              // Check if fully activated (has activatedAt, country, businessType, and wallet addresses)
              const hasCompletedActivation = !!(
                profile?.activatedAt &&
                profile?.country &&
                profile?.businessType &&
                walletAddresses.length > 0 &&
                walletAddresses.length <= 3
              );
              
              // Check verification - only if not already verified by status
              const isVerified = await isMerchantVerified(merchant.id);
              
              // Merchant is active if either fully activated OR verified
              isActive = hasCompletedActivation || isVerified;
            } catch (error) {
              // If there's an error checking activation, default to false
              console.error(`Error checking activation for merchant ${merchant.id}:`, error);
              isActive = false;
            }
          }
          
          return {
            ...merchant,
            active: isActive,
          };
        })
      );
      
      res.json(merchantsWithStatus);
    } catch (error) {
      console.error("Get merchants error:", error);
      res.status(500).json({ error: "Failed to get merchants" });
    }
  });

  // Get merchant by ID
  app.get("/api/admin/merchants/:id", requireAdmin, async (req, res) => {
    try {
      const merchant = await storage.getMerchant(req.params.id);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }
      const { apiKey: _key, webhookSecret: _secret, ...visible } = merchant;
      res.json(visible);
    } catch (error) {
      console.error("Get merchant error:", error);
      res.status(500).json({ error: "Failed to get merchant" });
    }
  });

  // Update merchant (approve/disable)
  app.patch("/api/admin/merchants/:id", requireSuperAdmin, async (req, res) => {
    try {
      const result = updateMerchantSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const merchant = await storage.getMerchant(req.params.id);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      // Log action
      await storage.createAuditLog({
        adminId: req.session.adminId!,
        action: "merchant.updated",
        entityType: "merchant",
        entityId: merchant.id,
        metadata: JSON.stringify(result.data),
      });

      // A stopped business keeps its records but cannot take new payments.
      if (result.data.active !== undefined) {
        const entry = await storage.getBlocklistEntry("merchant", merchant.id);
        if (!result.data.active && !entry) await storage.createBlocklistEntry({ type: "merchant", value: merchant.id, reason: "Stopped by an administrator", blockedBy: req.session.adminId! });
        if (result.data.active && entry) await storage.deleteBlocklistEntry(entry.id);
      }
      const { apiKey: _key, webhookSecret: _secret, ...visible } = merchant;
      res.json(visible);
    } catch (error) {
      console.error("Update merchant error:", error);
      res.status(500).json({ error: "Failed to update merchant" });
    }
  });

  // Issue/Revoke Merchant Badge
  app.post("/api/admin/merchants/:id/badge", requireAdmin, async (req, res) => {
    try {
      const { action } = req.body; // "issue" or "revoke"
      const merchant = await storage.getMerchant(req.params.id);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      if (action === "issue") {
        // Check if badge already exists
        const existingBadge = await storage.getMerchantBadge(merchant.id);
        if (existingBadge) {
          return res.status(400).json({ error: "Merchant already has a badge" });
        }

        // Create badge (you'll need to implement minting logic)
        const badge = await storage.createMerchantBadge({
          merchantId: merchant.id,
          tokenId: null,
          mintTxHash: null,
        });

        await storage.createAuditLog({
          adminId: req.session.adminId!,
          action: "badge.issued",
          entityType: "merchant",
          entityId: merchant.id,
        });

        res.json(badge);
      } else if (action === "revoke") {
        // Delete badge
        const badge = await storage.getMerchantBadge(merchant.id);
        if (badge) {
          const dbInstance = requireDb();
          await dbInstance.delete(merchantBadges).where(eq(merchantBadges.id, badge.id));
        }

        await storage.createAuditLog({
          adminId: req.session.adminId!,
          action: "badge.revoked",
          entityType: "merchant",
          entityId: merchant.id,
        });

        res.json({ success: true });
      } else {
        return res.status(400).json({ error: "Invalid action. Use 'issue' or 'revoke'" });
      }
    } catch (error) {
      console.error("Badge action error:", error);
      res.status(500).json({ error: "Failed to perform badge action" });
    }
  });

  // ========== PAYMENTS MANAGEMENT ==========

  // Get all payments (admin view)
  app.get("/api/admin/payments", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const allPayments = await dbInstance.select().from(payments).orderBy(desc(payments.createdAt));
      res.json(allPayments);
    } catch (error) {
      console.error("Get payments error:", error);
      res.status(500).json({ error: "Failed to get payments" });
    }
  });

  // Flag payment
  app.post("/api/admin/payments/:id/flag", requireAdmin, async (req, res) => {
    try {
      const { reason, notes } = req.body;
      const payment = await storage.getPayment(req.params.id);
      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }

      // Update payment metadata with flag info
      const metadata = payment.metadata ? JSON.parse(payment.metadata) : {};
      metadata.flagged = true;
      metadata.flagReason = reason;
      metadata.flagNotes = notes;
      metadata.flaggedBy = req.session.adminId;
      metadata.flaggedAt = new Date().toISOString();

      await storage.updatePayment(payment.id, { metadata: JSON.stringify(metadata) });

      await storage.createAuditLog({
        adminId: req.session.adminId!,
        action: "payment.flagged",
        entityType: "payment",
        entityId: payment.id,
        metadata: JSON.stringify({ reason, notes }),
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Flag payment error:", error);
      res.status(500).json({ error: "Failed to flag payment" });
    }
  });

  // ========== BUSINESS NAME CHANGE REQUESTS ==========

  // Get all change requests
  app.get("/api/admin/change-requests", requireAdmin, async (req, res) => {
    try {
      const status = req.query.status as "pending" | "approved" | "rejected" | undefined;
      const requests = await storage.getAllBusinessNameChangeRequests(status);
      res.json(requests);
    } catch (error) {
      console.error("Get change requests error:", error);
      res.status(500).json({ error: "Failed to get change requests" });
    }
  });

  // Approve/Reject change request
  app.post("/api/admin/change-requests/:id/review", requireAdmin, async (req, res) => {
    try {
      const { action } = req.body; // "approve" or "reject"
      const request = await storage.getBusinessNameChangeRequest(req.params.id);
      if (!request) {
        return res.status(404).json({ error: "Change request not found" });
      }

      if (request.status !== "pending") {
        return res.status(400).json({ error: "Request already reviewed" });
      }

      if (action === "approve") {
        // Update merchant profile
        const merchant = await storage.getMerchant(request.merchantId);
        if (merchant?.walletAddress) {
          await storage.upsertMerchantProfile({
            walletAddress: merchant.walletAddress,
            businessName: request.requestedName,
            logoUrl: null,
          });
        }

        await storage.updateBusinessNameChangeRequest(request.id, {
          status: "approved",
          reviewedBy: req.session.adminId!,
          reviewedAt: new Date(),
        });

        await storage.createAuditLog({
          adminId: req.session.adminId!,
          action: "change_request.approved",
          entityType: "change_request",
          entityId: request.id,
        });
      } else if (action === "reject") {
        await storage.updateBusinessNameChangeRequest(request.id, {
          status: "rejected",
          reviewedBy: req.session.adminId!,
          reviewedAt: new Date(),
        });

        await storage.createAuditLog({
          adminId: req.session.adminId!,
          action: "change_request.rejected",
          entityType: "change_request",
          entityId: request.id,
        });
      } else {
        return res.status(400).json({ error: "Invalid action. Use 'approve' or 'reject'" });
      }

      const updated = await storage.getBusinessNameChangeRequest(req.params.id);
      res.json(updated);
    } catch (error) {
      console.error("Review change request error:", error);
      res.status(500).json({ error: "Failed to review change request" });
    }
  });

  // ========== WEBHOOKS MANAGEMENT ==========

  // Get all webhook subscriptions
  app.get("/api/admin/webhooks", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const allSubscriptions = await dbInstance.select().from(webhookSubscriptions).orderBy(desc(webhookSubscriptions.createdAt));
      // Signing secrets belong to the merchant only.
      res.json(allSubscriptions.map(({ secret: _secret, ...subscription }) => subscription));
    } catch (error) {
      console.error("Get webhooks error:", error);
      res.status(500).json({ error: "Failed to get webhooks" });
    }
  });

  // ========== QR CODES MANAGEMENT ==========

  // Get all QR codes
  app.get("/api/admin/qr-codes", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const allQRCodes = await dbInstance.select().from(qrCodes).orderBy(desc(qrCodes.createdAt));
      res.json(allQRCodes);
    } catch (error) {
      console.error("Get QR codes error:", error);
      res.status(500).json({ error: "Failed to get QR codes" });
    }
  });

  // ========== GLOBAL CONFIG ==========

  // Get all config
  app.get("/api/admin/config", requireAdmin, async (req, res) => {
    try {
      const configs = await storage.getAllGlobalConfig();
      res.json(configs.filter(config => !config.key.startsWith("receiving-address:")));
    } catch (error) {
      console.error("Get config error:", error);
      res.status(500).json({ error: "Failed to get config" });
    }
  });

  // Update config
  app.put("/api/admin/config/:key", requireSuperAdmin, async (req, res) => {
    try {
      if (req.params.key.startsWith("receiving-address:")) return res.sendStatus(403);
      const result = updateConfigSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const config = await storage.upsertGlobalConfig({
        key: req.params.key,
        value: result.data.value,
        description: result.data.description,
        updatedBy: req.session.adminId!,
      });

      await storage.createAuditLog({
        adminId: req.session.adminId!,
        action: "config.updated",
        entityType: "config",
        entityId: config.key,
        metadata: JSON.stringify({ value: config.value }),
      });

      res.json(config);
    } catch (error) {
      console.error("Update config error:", error);
      res.status(500).json({ error: "Failed to update config" });
    }
  });

  // ========== BLOCKLIST ==========

  // Get all blocklist entries
  app.get("/api/admin/blocklist", requireAdmin, async (req, res) => {
    try {
      const entries = await storage.getAllBlocklistEntries();
      res.json(entries);
    } catch (error) {
      console.error("Get blocklist error:", error);
      res.status(500).json({ error: "Failed to get blocklist" });
    }
  });

  // Add to blocklist
  app.post("/api/admin/blocklist", requireAdmin, async (req, res) => {
    try {
      const result = blocklistEntrySchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      // Check if already blocked
      const existing = await storage.getBlocklistEntry(result.data.type, result.data.value);
      if (existing) {
        return res.status(400).json({ error: "Already in blocklist" });
      }

      const entry = await storage.createBlocklistEntry({
        type: result.data.type,
        value: result.data.value,
        reason: result.data.reason || null,
        blockedBy: req.session.adminId!,
      });

      await storage.createAuditLog({
        adminId: req.session.adminId!,
        action: "blocklist.added",
        entityType: "blocklist",
        entityId: entry.id,
        metadata: JSON.stringify({ type: entry.type, value: entry.value }),
      });

      res.json(entry);
    } catch (error) {
      console.error("Add to blocklist error:", error);
      res.status(500).json({ error: "Failed to add to blocklist" });
    }
  });

  // Remove from blocklist
  app.delete("/api/admin/blocklist/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteBlocklistEntry(req.params.id);

      await storage.createAuditLog({
        adminId: req.session.adminId!,
        action: "blocklist.removed",
        entityType: "blocklist",
        entityId: req.params.id,
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Remove from blocklist error:", error);
      res.status(500).json({ error: "Failed to remove from blocklist" });
    }
  });

  // ========== AUDIT LOGS ==========

  // Get audit logs
  app.get("/api/admin/audit-logs", requireAdmin, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const logs = await storage.getAuditLogs(limit);
      res.json(logs);
    } catch (error) {
      console.error("Get audit logs error:", error);
      res.status(500).json({ error: "Failed to get audit logs" });
    }
  });

  // ========== NOTIFICATIONS ==========

  const sendNotificationSchema = z.object({
    merchantId: z.string().optional(), // If not provided, send to all merchants
    title: z.string().min(1, "Title is required"),
    message: z.string().min(1, "Message is required"),
    type: z.enum(["info", "warning", "success", "error"]).optional().default("info"),
  });

  // Send notification to merchant(s)
  app.post("/api/admin/notifications/send", requireAdmin, async (req, res) => {
    try {
      const result = sendNotificationSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { merchantId, title, message, type } = result.data;
      const admin = (req as any).admin;
      const dbInstance = requireDb();

      if (merchantId) {
        // Send to specific merchant
        const merchant = await storage.getMerchant(merchantId);
        if (!merchant) {
          return res.status(404).json({ error: "Merchant not found" });
        }

        const [notification] = await dbInstance.insert(notifications).values({
          merchantId,
          title,
          message,
          type: type || "info",
          read: false,
          createdBy: admin.id,
        }).returning();

        res.json(notification);
      } else {
        // Send to all merchants
        const allMerchants = await dbInstance.select().from(merchants);
        const createdNotifications = [];

        for (const merchant of allMerchants) {
          const [notification] = await dbInstance.insert(notifications).values({
            merchantId: merchant.id,
            title,
            message,
            type: type || "info",
            read: false,
            createdBy: admin.id,
          }).returning();
          createdNotifications.push(notification);
        }

        res.json({
          success: true,
          count: createdNotifications.length,
          notifications: createdNotifications
        });
      }
    } catch (error) {
      console.error("Send notification error:", error);
      res.status(500).json({ error: "Failed to send notification" });
    }
  });

  // Admin Invite Management Routes
  const generateAdminInviteSchema = z.object({
    type: z.enum(["ADMIN_BOOTSTRAP", "ADMIN_GENERATED", "MASTER"]).default("ADMIN_GENERATED"),
    expiresInHours: z.coerce.number().int().positive().optional(),
    expiresAt: z.string().datetime().optional(),
    count: z.coerce.number().int().positive().max(100).default(1),
    code: z.string().min(4).max(20).regex(/^[A-Z0-9]+$/i, "Code must be alphanumeric").optional(),
    maxUsages: z.coerce.number().int().positive().optional(), // For MASTER codes
  });

  // Generate invite code (admin)
  app.post("/api/admin/invites/generate", requireAdmin, rateLimit, async (req, res) => {
    try {
      const result = generateAdminInviteSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { type, expiresInHours, expiresAt, count, code: customCode, maxUsages } = result.data;
      const admin = (req as any).admin;

      // Validate admin exists
      if (!admin || !admin.id) {
        console.error("Admin not found in request:", {
          adminId: req.session?.adminId,
          admin: admin,
          hasSession: !!req.session
        });
        return res.status(401).json({ error: "Admin authentication required" });
      }

      console.log("Generating invite code:", {
        type,
        expiresInHours,
        expiresAt,
        count,
        customCode,
        adminId: admin.id
      });

      // Helper to generate unique code
      const generateCode = () => {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let code = "";
        for (let i = 0; i < 6; i++) {
          code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
      };

      // Helper to hash code
      const hashCode = (code: string) => {
        return createHash("sha256").update(code.toUpperCase()).digest("hex");
      };

      if (customCode) {
        // Handle custom code generation
        if (count > 1) {
          return res.status(400).json({ error: "Cannot generate multiple invites with the same custom code" });
        }

        const normalizedCode = customCode.toUpperCase();
        const codeHash = hashCode(normalizedCode);

        const existing = await storage.getInviteCodeByHash(codeHash);
        if (existing) {
          return res.status(400).json({ error: "Invite code already exists" });
        }

        // Calculate expiry
        let finalExpiresAt: Date | null = null;
        if (expiresAt) {
          finalExpiresAt = new Date(expiresAt);
          if (isNaN(finalExpiresAt.getTime())) {
            return res.status(400).json({ error: "Invalid expiry date format" });
          }
        } else if (expiresInHours) {
          finalExpiresAt = new Date();
          finalExpiresAt.setHours(finalExpiresAt.getHours() + expiresInHours);
        }

        try {
          const inviteData = {
            codeHash,
            rawCode: normalizedCode,
            type: type as "ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "USER_GENERATED" | "MASTER",
            createdByAdminId: admin.id,
            expiresAt: finalExpiresAt,
            maxUsages: type === "MASTER" ? (maxUsages || null) : null,
          };

          console.log("Creating invite code with data:", {
            codeHash: codeHash.substring(0, 10) + "...",
            rawCode: normalizedCode,
            type,
            createdByAdminId: admin.id,
            expiresAt: finalExpiresAt
          });

          const invite = await storage.createInviteCode(inviteData);

          // Return single result
          res.json({
            success: true,
            count: 1,
            invites: [{
              id: invite.id,
              code: normalizedCode,
              inviteLink: `${publicOrigin()}/${normalizedCode}`,
              type: invite.type,
              expiresAt: invite.expiresAt,
              createdAt: invite.createdAt,
            }]
          });
          return;
        } catch (dbError: any) {
          console.error("Database error creating invite code:", dbError);
          // Check for unique constraint violation
          if (dbError.code === '23505' || dbError.message?.includes('unique') || dbError.message?.includes('duplicate')) {
            return res.status(400).json({ error: "Invite code already exists" });
          }
          throw dbError; // Re-throw to be caught by outer catch
        }
      }

      // Random generation flow
      const generated = [];
      for (let i = 0; i < count; i++) {
        let code: string;
        let codeHash: string;
        let attempts = 0;
        let inviteCreated = false;

        while (!inviteCreated) {
          // Generate unique code
          do {
            code = generateCode();
            codeHash = hashCode(code);
            const existing = await storage.getInviteCodeByHash(codeHash);
            if (!existing) break;
            attempts++;
            if (attempts > 10) {
              throw new Error("Failed to generate unique invite code");
            }
          } while (true);

          // Calculate expiry
          let finalExpiresAt: Date | null = null;
          if (expiresAt) {
            finalExpiresAt = new Date(expiresAt);
            if (isNaN(finalExpiresAt.getTime())) {
              throw new Error("Invalid expiry date format");
            }
          } else if (expiresInHours) {
            finalExpiresAt = new Date();
            finalExpiresAt.setHours(finalExpiresAt.getHours() + expiresInHours);
          }

          try {
            const inviteData = {
              codeHash,
              rawCode: code,
              type: type as "ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "USER_GENERATED" | "MASTER",
              createdByAdminId: admin.id,
              expiresAt: finalExpiresAt,
              maxUsages: type === "MASTER" ? (maxUsages || null) : null,
            };

            console.log(`Creating invite code ${i + 1}/${count}:`, {
              codeHash: codeHash.substring(0, 10) + "...",
              rawCode: code,
              type,
              createdByAdminId: admin.id,
              expiresAt: finalExpiresAt
            });

            const invite = await storage.createInviteCode(inviteData);

            generated.push({
              id: invite.id,
              code,
              inviteLink: `${publicOrigin()}/${code}`,
              type: invite.type,
              expiresAt: invite.expiresAt,
              createdAt: invite.createdAt,
            });
            inviteCreated = true;
          } catch (dbError: any) {
            console.error(`Database error creating invite code ${i + 1}/${count}:`, dbError);
            // Check for unique constraint violation (race condition)
            if (dbError.code === '23505' || dbError.message?.includes('unique') || dbError.message?.includes('duplicate')) {
              // Code was created between our check and insert - try again with new code
              attempts = 0;
              continue; // Continue while loop to generate new code
            }
            throw dbError; // Re-throw other errors to be caught by outer catch
          }
        }
      }

      res.json({
        success: true,
        count: generated.length,
        invites: generated
      });
    } catch (error: any) {
      console.error("Generate admin invite error:", error);
      console.error("Error stack:", error?.stack);
      console.error("Request body:", req.body);
      console.error("Admin ID:", req.session?.adminId);

      // Provide more detailed error message
      const errorMessage = error?.message || "Failed to generate invite codes";
      const statusCode = error?.statusCode || 500;

      // In development, show full error details
      if (process.env.NODE_ENV === 'development') {
        res.status(statusCode).json({
          error: errorMessage,
          details: String(error),
          stack: error?.stack,
          body: req.body
        });
      } else {
        res.status(statusCode).json({ error: errorMessage });
      }
    }
  });

  // Delete invite code (admin only)
  app.delete("/api/admin/invites/:id", requireAdmin, rateLimit, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const admin = await storage.getAdminUser(req.session.adminId!);

      if (!admin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Check if invite exists
      const invite = await storage.getInviteCodeById(id);
      if (!invite) {
        return res.status(404).json({ error: "Invite code not found" });
      }

      // Delete the invite
      await storage.deleteInviteCode(id);

      // Log the deletion
      await storage.createAuditLog({
        adminId: admin.id,
        action: "DELETE_INVITE_CODE",
        entityType: "invite",
        entityId: id,
        metadata: JSON.stringify({
          deletedCode: invite.rawCode,
          deletedType: invite.type,
        }),
      });

      res.json({
        success: true,
        message: "Invite code deleted successfully",
      });
    } catch (error: any) {
      console.error("Delete invite code error:", error);
      res.status(500).json({ error: "Failed to delete invite code" });
    }
  });

  // List all invite codes (admin)
  app.get("/api/admin/invites", requireAdmin, rateLimit, async (req, res) => {
    try {
      const invites = await storage.getAllInviteCodes();

      // Include raw codes for admin display (they can see unused codes)
      const sanitized = invites.map(invite => {
        const isExpired = invite.expiresAt && new Date(invite.expiresAt) < new Date();
        const status = invite.usedAt ? "used" : isExpired ? "expired" : "unused";

        return {
          id: invite.id,
          code: invite.rawCode || null, // Show raw code for admin
          inviteLink: invite.rawCode ? `${publicOrigin()}/${invite.rawCode}` : null,
          type: invite.type,
          createdByUserId: invite.createdByUserId,
          createdByAdminId: invite.createdByAdminId,
          usedByUserId: invite.usedByUserId,
          walletAddressUsed: invite.walletAddressUsed ?
            `${invite.walletAddressUsed.slice(0, 6)}...${invite.walletAddressUsed.slice(-4)}` :
            null,
          expiresAt: invite.expiresAt,
          usedAt: invite.usedAt,
          createdAt: invite.createdAt,
          status,
        };
      });

      res.json({ invites: sanitized });
    } catch (error) {
      console.error("Get admin invites error:", error);
      res.status(500).json({ error: "Failed to get invite codes" });
    }
  });

  // Expire invite code (admin)
  app.post("/api/admin/invites/:id/expire", requireAdmin, rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      const invite = await storage.getInviteCodeById(id);

      if (!invite) {
        return res.status(404).json({ error: "Invite code not found" });
      }

      if (invite.usedAt) {
        return res.status(400).json({ error: "Invite code already used" });
      }

      // Set expiry to now
      await storage.updateInviteCode(id, {
        expiresAt: new Date(),
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Expire invite error:", error);
      res.status(500).json({ error: "Failed to expire invite code" });
    }
  });

  // Get invite stats (admin)
  app.get("/api/admin/invites/stats", requireAdmin, rateLimit, async (req, res) => {
    try {
      const invites = await storage.getAllInviteCodes();

      const stats = {
        total: invites.length,
        unused: invites.filter(i => !i.usedAt && (!i.expiresAt || new Date(i.expiresAt) >= new Date())).length,
        used: invites.filter(i => i.usedAt).length,
        expired: invites.filter(i => !i.usedAt && i.expiresAt && new Date(i.expiresAt) < new Date()).length,
        byType: {
          ADMIN_BOOTSTRAP: invites.filter(i => i.type === "ADMIN_BOOTSTRAP").length,
          ADMIN_GENERATED: invites.filter(i => i.type === "ADMIN_GENERATED").length,
          USER_GENERATED: invites.filter(i => i.type === "USER_GENERATED").length,
        },
      };

      res.json(stats);
    } catch (error) {
      console.error("Get invite stats error:", error);
      res.status(500).json({ error: "Failed to get invite stats" });
    }
  });

  // ========== EMAIL MANAGEMENT ==========

  // Get global email config
  app.get("/api/admin/email/config", requireAdmin, async (req, res) => {
    try {
      const { getEmailConfig } = await import("../services/emailConfigService.js");
      const config = await getEmailConfig();
      res.json(config);
    } catch (error) {
      console.error("Get email config error:", error);
      res.status(500).json({ error: "Failed to get email config" });
    }
  });

  // Toggle global email enabled
  app.post("/api/admin/email/toggle", requireAdmin, async (req, res) => {
    try {
      const { enabled } = req.body;
      if (typeof enabled !== "boolean") {
        return res.status(400).json({ error: "enabled must be a boolean" });
      }

      const { setEmailGloballyEnabled } = await import("../services/emailConfigService.js");
      await setEmailGloballyEnabled(enabled);
      res.json({ success: true, enabled });
    } catch (error) {
      console.error("Toggle email error:", error);
      res.status(500).json({ error: "Failed to toggle email" });
    }
  });

  // Get email usage stats
  app.get("/api/admin/email/stats", requireAdmin, async (req, res) => {
    try {
      const { getEmailUsageStats } = await import("../services/emailConfigService.js");
      const stats = await getEmailUsageStats();
      res.json(stats);
    } catch (error) {
      console.error("Get email stats error:", error);
      res.status(500).json({ error: "Failed to get email stats" });
    }
  });

  // Get email logs (paginated)
  app.get("/api/admin/email/logs", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const merchantId = req.query.merchantId as string | undefined;

      let query = dbInstance.select().from(emailLogs);

      if (merchantId) {
        query = query.where(eq(emailLogs.merchantId, merchantId)) as any;
      }

      const logs = await query
        .orderBy(desc(emailLogs.createdAt))
        .limit(limit)
        .offset(offset);

      const total = await dbInstance
        .select({ count: sql<number>`count(*)` })
        .from(emailLogs)
        .then((result) => parseInt(result[0]?.count?.toString() || "0"));

      res.json({ logs, total, limit, offset });
    } catch (error) {
      console.error("Get email logs error:", error);
      res.status(500).json({ error: "Failed to get email logs" });
    }
  });

  // Disable email for specific merchant
  app.post("/api/admin/email/merchant/:merchantId/disable", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      await dbInstance
        .update(merchants)
        .set({ emailEnabled: false })
        .where(eq(merchants.id, req.params.merchantId));

      res.json({ success: true });
    } catch (error) {
      console.error("Disable merchant email error:", error);
      res.status(500).json({ error: "Failed to disable merchant email" });
    }
  });

  // Enable email for specific merchant
  app.post("/api/admin/email/merchant/:merchantId/enable", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const merchant = await dbInstance
        .select()
        .from(merchants)
        .where(eq(merchants.id, req.params.merchantId))
        .limit(1);

      if (merchant.length === 0) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      // Only enable if merchant has premium or enterprise plan
      if (merchant[0].premiumPlan === "free") {
        return res.status(400).json({ error: "Free plan merchants cannot have email enabled" });
      }

      await dbInstance
        .update(merchants)
        .set({ emailEnabled: true })
        .where(eq(merchants.id, req.params.merchantId));

      res.json({ success: true });
    } catch (error) {
      console.error("Enable merchant email error:", error);
      res.status(500).json({ error: "Failed to enable merchant email" });
    }
  });

  // Upgrade merchant to Enterprise (unlimited emails)
  app.post("/api/admin/merchants/:merchantId/upgrade-enterprise", requireSuperAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const merchant = await dbInstance
        .select()
        .from(merchants)
        .where(eq(merchants.id, req.params.merchantId))
        .limit(1);

      if (merchant.length === 0) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      await dbInstance
        .update(merchants)
        .set({
          premiumPlan: "enterprise",
          isPremium: true,
          premiumStatus: "active",
          // Enterprise: unlimited emails
          emailEnabled: true,
          emailPlanLimit: null, // NULL = unlimited
        })
        .where(eq(merchants.id, req.params.merchantId));

      res.json({ success: true });
    } catch (error) {
      console.error("Upgrade to enterprise error:", error);
      res.status(500).json({ error: "Failed to upgrade merchant to enterprise" });
    }
  });

  // Get merchant email usage
  app.get("/api/admin/email/merchant/:merchantId/stats", requireAdmin, async (req, res) => {
    try {
      const dbInstance = requireDb();
      const merchant = await dbInstance
        .select()
        .from(merchants)
        .where(eq(merchants.id, req.params.merchantId))
        .limit(1);

      if (merchant.length === 0) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      const logs = await dbInstance
        .select()
        .from(emailLogs)
        .where(eq(emailLogs.merchantId, req.params.merchantId))
        .orderBy(desc(emailLogs.createdAt))
        .limit(100);

      const stats = {
        merchant: {
          emailEnabled: merchant[0].emailEnabled,
          emailRecipientsUsed: merchant[0].emailRecipientsUsed,
          emailPlanLimit: merchant[0].emailPlanLimit,
          emailRecipients: merchant[0].emailRecipients || [],
        },
        recentLogs: logs,
        totalSent: logs.filter(l => l.status === "sent").length,
        totalFailed: logs.filter(l => l.status === "failed").length,
        totalSkipped: logs.filter(l => l.status === "skipped").length,
      };

      res.json(stats);
    } catch (error) {
      console.error("Get merchant email stats error:", error);
      res.status(500).json({ error: "Failed to get merchant email stats" });
    }
  });
}

