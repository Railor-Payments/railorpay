import { publicOrigin } from "../lib/publicOrigin.js";
import type { Express, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { storage } from "../storage.js";
import { createHash } from "crypto";
import { rateLimit } from "../middleware/rateLimit.js";

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// Helper function to generate a 6-character invite code
function generateInviteCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Helper function to hash invite code
function hashInviteCode(code: string): string {
  return createHash("sha256").update(code.toUpperCase()).digest("hex");
}

const validateInviteCodeSchema = z.object({
  code: z.string().min(6).max(6).regex(/^[A-Z0-9]{6}$/i, "Invalid invite code format"),
});

const generateInviteCodeSchema = z.object({
  expiresInHours: z.coerce.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  type: z.enum(["ADMIN_BOOTSTRAP", "ADMIN_GENERATED", "USER_GENERATED"]).optional(),
});

export function registerInviteRoutes(app: Express) {
  // Validate invite code (public endpoint, rate limited)
  app.post(
    "/api/invites/validate",
    rateLimit,
    async (req, res) => {
      try {
        const result = validateInviteCodeSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({ error: result.error.errors[0].message });
        }

        const normalizedCode = result.data.code.toUpperCase().trim();
        const codeHash = hashInviteCode(normalizedCode);
        const invite = await storage.getInviteCodeByHash(codeHash);

        if (!invite) {
          return res.status(400).json({
            valid: false,
            error: "Invalid or expired Railor Pay invite code"
          });
        }

        // Check if already used
        if (invite.usedAt || invite.usedByUserId) {
          return res.status(400).json({
            valid: false,
            error: "Invalid or expired Railor Pay invite code"
          });
        }

        // Check if expired
        if (invite.expiresAt && new Date(invite.expiresAt) < new Date()) {
          return res.status(400).json({
            valid: false,
            error: "Invalid or expired Railor Pay invite code"
          });
        }

        res.json({
          valid: true,
          type: invite.type
        });
      } catch (error) {
        console.error("Validate invite code error:", error);
        res.status(500).json({ error: "Failed to validate invite code" });
      }
    }
  );

  // Get user's invite codes (authenticated)
  app.get(
    "/api/invites",
    requireAuth,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.session.userId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const invites = await storage.getUserInviteCodes(req.session.userId);
        const quota = await storage.getUserInviteQuota(req.session.userId);

        // Always show the raw code - invite codes are not secret
        // For USER_GENERATED codes, rawCode is always preserved
        const sanitizedInvites = invites.map(invite => {
          // Ensure rawCode is properly handled - check for null, undefined, or empty string
          const rawCode = invite.rawCode && typeof invite.rawCode === 'string' && invite.rawCode.trim().length > 0
            ? invite.rawCode.trim()
            : null;
          const hasRawCode = rawCode !== null;

          // Log warning for USER_GENERATED codes without rawCode
          if (invite.type === "USER_GENERATED" && !hasRawCode) {
            console.warn(`Warning: USER_GENERATED invite ${invite.id} is missing rawCode`);
          }

          return {
            id: invite.id,
            type: invite.type,
            code: rawCode || "", // Always show the code if available
            inviteLink: hasRawCode ? `${publicOrigin()}/${rawCode}` : null,
            usedAt: invite.usedAt,
            walletAddressUsed: invite.walletAddressUsed ?
              `${invite.walletAddressUsed.slice(0, 6)}...${invite.walletAddressUsed.slice(-4)}` :
              null,
            expiresAt: invite.expiresAt,
            createdAt: invite.createdAt,
            status: invite.usedAt ? "used" :
              (invite.expiresAt && new Date(invite.expiresAt) < new Date()) ? "expired" :
                "unused",
          };
        });

        res.json({
          invites: sanitizedInvites,
          quota,
        });
      } catch (error) {
        console.error("Get user invites error:", error);
        res.status(500).json({ error: "Failed to get invite codes" });
      }
    }
  );

  // Generate invite code (authenticated user)
  app.post(
    "/api/invites/generate",
    requireAuth,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.session.userId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        // Check quota
        const quota = await storage.getUserInviteQuota(req.session.userId);
        if (quota.remaining <= 0) {
          return res.status(403).json({
            error: "Weekly invite quota exceeded. You can generate 5 invites every 7 days."
          });
        }

        // Generate unique code
        let code: string;
        let codeHash: string;
        let attempts = 0;
        do {
          code = generateInviteCode();
          codeHash = hashInviteCode(code);
          const existing = await storage.getInviteCodeByHash(codeHash);
          if (!existing) break;
          attempts++;
          if (attempts > 10) {
            return res.status(500).json({ error: "Failed to generate unique invite code" });
          }
        } while (true);

        // Calculate expiry (default: 30 days for user-generated)
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30);

        // Create invite code
        // Note: We keep rawCode in database permanently for USER_GENERATED codes
        // so users can view them in their dashboard. It's never cleared for user-generated codes.
        const invite = await storage.createInviteCode({
          codeHash,
          rawCode: code, // Stored permanently for USER_GENERATED codes
          type: "USER_GENERATED",
          createdByUserId: req.session.userId,
          expiresAt,
        });

        // Verify rawCode was stored correctly
        if (!invite.rawCode || invite.rawCode !== code) {
          console.warn(`Warning: rawCode mismatch for invite ${invite.id}. Expected: ${code}, Got: ${invite.rawCode}`);
        }

        // Return code (users can see it in their dashboard)
        res.json({
          id: invite.id,
          code: invite.rawCode || code, // Use stored rawCode if available, fallback to generated code
          inviteLink: `${publicOrigin()}/${invite.rawCode || code}`,
          expiresAt: invite.expiresAt,
          createdAt: invite.createdAt,
        });
      } catch (error) {
        console.error("Generate invite code error:", error);
        res.status(500).json({ error: "Failed to generate invite code" });
      }
    }
  );

  // Get invite quota (authenticated)
  app.get(
    "/api/invites/quota",
    requireAuth,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.session.userId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const quota = await storage.getUserInviteQuota(req.session.userId);
        res.json(quota);
      } catch (error) {
        console.error("Get invite quota error:", error);
        res.status(500).json({ error: "Failed to get invite quota" });
      }
    }
  );

  // Get referral stats (authenticated)
  app.get(
    "/api/referrals/stats",
    requireAuth,
    rateLimit,
    async (req, res) => {
      try {
        if (!req.session.userId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        // Get merchant for this user
        const merchant = await storage.getMerchantByUserId(req.session.userId);
        if (!merchant) {
          return res.status(404).json({ error: "Merchant not found" });
        }

        // Count successful referrals (used invite codes created by this merchant)
        const invites = await storage.getUserInviteCodes(req.session.userId);
        const referralCount = invites.filter(invite => invite.usedAt !== null).length;

        // Calculate tier based on referral count
        let tier = "none";
        if (referralCount >= 50) {
          tier = "titan";
        } else if (referralCount >= 20) {
          tier = "professor";
        } else if (referralCount >= 10) {
          tier = "master";
        } else if (referralCount >= 5) {
          tier = "leader";
        }

        // Update merchant's referral count and tier if changed
        if (merchant.referralCount !== referralCount || merchant.referralTier !== tier) {
          await storage.updateMerchantReferralStats(merchant.id, referralCount, tier);
        }

        res.json({
          referralCount,
          tier,
        });
      } catch (error) {
        console.error("Get referral stats error:", error);
        res.status(500).json({ error: "Failed to get referral stats" });
      }
    }
  );
}
