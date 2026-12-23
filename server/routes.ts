import { countReferral } from "./aeoReferral.js";
import { registerProductRoutes } from "./routes/products.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerBusinessRoutes } from "./routes/businesses.js";
import { ProjectError, projectFor, requireOwner, sessionOnly } from "./middleware/workspace.js";
import { checkoutProject } from "./services/projectBrand.js";
import { publicUrlProblem } from "./lib/publicHttp.js";
import { globalConfig, merchants as merchantTable } from "../shared/schema.js";
import { receivingAddress, receivingKey } from "./services/receivingAddress.js";
import { parseReceivingAddress } from "../shared/receivingAddress.js";
import { and, eq, isNull, sql } from "drizzle-orm";
import { registerIdentityRoutes } from "./routes/identity.js";
import { checkoutBrandSchema, parseBrand, defaultBrand } from "../shared/checkoutBrand.js";
import { arcNetwork } from "../shared/arcNetwork.js";
import { ARC_CHAIN_ID, ARC_RPC_URL } from "./config.js";
import { CheckoutError, getCheckoutSpec } from "./services/checkoutSpec.js";
import { getExplorerLink } from "./services/arcService.js";
import { publicOrigin } from "./lib/publicOrigin.js";
import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { storage, legacyMerchantReference, generateWebhookSecret } from "./storage.js";
import { db, pool } from "./db.js";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { z } from "zod";
import { verifyMessage } from "viem";
import { registerPaymentRoutes } from "./routes/payments.js";
import { registerRefundRoutes } from "./routes/refunds.js";
import { registerWebhookRoutes } from "./routes/webhooks.js";
import { registerVerificationRoutes } from "./routes/verification.js";
import { registerProofRoutes } from "./routes/proofs.js";
import { registerQRCodeRoutes } from "./routes/qrCodes.js";
import { registerApiKeyRoutes } from "./routes/apiKeys.js";
import { registerBridgeRoutes } from "./routes/bridge.js";
import { startPaymentChecker } from "./services/paymentService.js";
import { startTxWatcher } from "./services/txWatcher.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { FEATURE_FLAGS } from "./config.js";
import { upload } from "./middleware/upload.js";
import { put } from "@vercel/blob";
import sharp from "sharp";

declare module "express-session" {
  interface SessionData {
    walletLogin?: { linkTo?: string; address: string; message: string; expiresAt: number };
    userId?: string;
    merchantId?: string;
    adminId?: string;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const hashBuffer = Buffer.from(hash, "hex");
  const testHash = scryptSync(password, salt, 64);
  return timingSafeEqual(hashBuffer, testHash);
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

function requireMerchant(req: Request, res: Response, next: NextFunction) {
  if (!req.session.merchantId) {
    return res.status(404).json({ error: "No merchant found" });
  }
  next();
}

const registerSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().min(1, "Name is required"),
});

const loginSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

const createPaymentSchema = z.object({
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be a positive number"),
  currency: z.string().optional().default("USDC"), // Payment asset (what user pays with)
  settlementCurrency: z.enum(["USDC", "EURC"]).optional(), // Settlement currency (USDC or EURC on Arc)
  paymentAsset: z.string().optional(), // Specific asset identifier (e.g., "USDC_ARC", "USDC_BASE", "ETH_BASE")
  solanaWallet: z.string().min(32).max(44).optional(),
  paymentChainId: z.coerce.number().int().optional(), // Chain ID where payment is made
  conversionPath: z.string().optional(), // JSON string describing conversion path
  estimatedFees: z.string().optional(), // Estimated network/gas fees
  description: z.string().optional(),
  customerEmail: z.string().email("Invalid email").optional().or(z.literal("").transform(() => undefined)),
  expiresInMinutes: z.coerce.number().int().positive().optional(),
  isTest: z.coerce.boolean().optional(), // Coerce to boolean to handle string "true"/"false"
  gasSponsored: z.coerce.boolean().optional().default(false), // Gas sponsorship preference
  merchantFeePercentage: z.coerce.number().min(0).max(100).optional(), // Merchant fee percentage (0-100)
  metadata: z.string().optional(), // JSON string for additional metadata (e.g., products, productImages)
  projectId: z.string().max(64).nullable().optional(), // Project inside the business
});

const createInvoiceSchema = z.object({
  sendInvoiceEmail: z.boolean().optional(),
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be a positive number"),
  currency: z.string().optional().default("USDC"),
  customerEmail: z.string().email("Invalid customer email"),
  customerName: z.string().optional(),
  description: z.string().optional(),
  dueDate: z.string().optional(),
  isTest: z.boolean().optional(),
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Trust proxy - CRITICAL for Vercel/serverless to set cookies correctly
  // Without this, Express thinks requests are HTTP (insecure) when they're actually HTTPS behind Vercel's proxy
  app.set('trust proxy', 1);

  // CORS middleware for API routes
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set([publicOrigin(), "https://railor.xyz", "https://www.railor.xyz"]);
    if (process.env.VERCEL_URL) allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
    const localOrigin = process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin ?? "");
    if (origin && (allowedOrigins.has(origin) || localOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
    }

    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');

    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // Configure session store - use PostgreSQL (required)
  const PgSession = connectPgSimple(session);
  const sessionStore = new PgSession({
    pool: pool, // Use the PostgreSQL pool directly
    tableName: "session", // Table name for sessions
    createTableIfMissing: true, // Auto-create table if it doesn't exist
    pruneSessionInterval: false, // Disable automatic pruning in serverless
  });

  // Determine if we should use secure cookies
  // In preview mode (localhost), we're on HTTP, so secure cookies won't work
  const isLocalhost = ["127.0.0.1", "localhost"].includes(new URL(publicOrigin()).hostname) || process.env.NODE_ENV !== "production";
  const useSecureCookies = process.env.NODE_ENV === "production" && !isLocalhost;

  app.use(
    session({
      store: sessionStore,
      secret: process.env.SESSION_SECRET || randomBytes(32).toString("hex"),
      resave: false,
      saveUninitialized: false, // Only save sessions that are modified
      cookie: {
        secure: useSecureCookies, // Only secure on HTTPS (not localhost)
        httpOnly: true,
        sameSite: "lax", // Use "lax" for same-site requests (frontend and API on same domain)
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        path: "/",
        // Don't set domain - let browser handle it automatically for same-domain cookies
      },
    })
  );

  // Health check endpoint for SDK ping
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      version: "1.0.0"
    });
  });

  registerIdentityRoutes(app);
  registerBusinessRoutes(app);
  app.post("/api/auth/register", rateLimit, async (req, res) => {
    try {
      const result = registerSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { email, password, name } = result.data;
      if (email.toLowerCase().endsWith("@wallet.local")) return res.status(400).json({ error: "Use your business email" });

      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ error: "Email already registered" });
      }

      const hashedPassword = hashPassword(password);
      const user = await storage.createUser({
        email,
        password: hashedPassword,
        name,
      });

      const merchant = await storage.createMerchant({
        userId: user.id,
        name: `${name}'s Business`,
        apiKey: legacyMerchantReference(),
        webhookSecret: generateWebhookSecret(),
      });

      await storage.createTreasuryBalance({
        merchantId: merchant.id,
        currency: "USDC",
        balance: "0",
      });

      await storage.createTreasuryBalance({
        merchantId: merchant.id,
        currency: "EURC",
        balance: "0",
      });

      req.session.userId = user.id;
      await countReferral(req,null,true);
      req.session.merchantId = merchant.id;

      res.json({
        user: { id: user.id, email: user.email, name: user.name },
        merchant: { id: merchant.id, name: merchant.name },
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ error: "Registration failed" });
    }
  });

  app.post("/api/auth/login", rateLimit, async (req, res) => {
    try {
      const result = loginSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { email, password } = result.data;

      const user = await storage.getUserByEmail(email);
      if (!user || user.email.toLowerCase().endsWith("@wallet.local") || user.password === "verified-email" || !verifyPassword(password, user.password)) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const merchant = await storage.getMerchantByUserId(user.id);

      req.session.userId = user.id;
      req.session.merchantId = merchant?.id;

      res.json({
        user: { id: user.id, email: user.email, name: user.name },
        merchant: merchant ? { id: merchant.id, name: merchant.name } : null,
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  const walletAddress = z.string().regex(/^0x[0-9a-f]{40}$/i);
  app.post("/api/contact", rateLimit, async (req, res) => {
    const input = z.object({
      email: z.string().trim().email().max(254),
      message: z.string().trim().min(10).max(2500),
    }).safeParse(req.body);
    if (!input.success) return res.status(400).json({ sent: false });
    if (!process.env.RESEND_API_KEY) return res.status(503).json({ sent: false });
    try {
      const { Resend } = await import("resend");
      const { data, error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: process.env.EMAIL_FROM || "Railor Pay <no-reply@pay.railor.xyz>",
        to: process.env.PAY_CONTACT_EMAIL || "support@railor.xyz",
        subject: "Railor Pay merchant inquiry",
        replyTo: input.data.email,
        text: input.data.message,
      });
      if (!error && data?.id) return res.json({ sent: true });
    } catch {
      // Preserve the form so the visitor can retry.
    }
    return res.status(502).json({ sent: false });
  });

  app.post("/api/auth/wallet-challenge", rateLimit, (req, res) => {
    const parsed = walletAddress.safeParse(req.body?.address);
    if (!parsed.success) return res.status(400).json({ error: "Invalid wallet address" });
    const address = parsed.data.toLowerCase();
    const linkTo = req.body.link === true ? req.session.merchantId : undefined;
    if (req.body.link === true && !linkTo) return res.status(401).json({error:"Sign in first."});
    const message = [linkTo ? "Link this receiving wallet to Railor Pay workspace " + linkTo : "Sign in to the Railor Pay merchant workspace.", publicOrigin(),
      "Wallet: " + address, "Nonce: " + randomBytes(32).toString("hex")].join("\n");
    req.session.walletLogin = { linkTo, address, message, expiresAt: Date.now() + 300_000 };
    req.session.save(error => {
      if (error) return res.status(503).json({ error: "Unable to start sign-in. Try again." });
      res.setHeader("Cache-Control", "no-store");
      res.json({ message });
    });
  });

  app.post("/api/auth/wallet-login", rateLimit, async (req, res) => {
    try {
      const { address, signature, message, inviteCode } = req.body;
      const referralCodeRaw =
        typeof req.body?.referralCode === "string" ? req.body.referralCode : inviteCode;
      const parsed = walletAddress.safeParse(address);
      if (!parsed.success) return res.status(400).json({ error: "Invalid wallet address" });
      const normalizedAddress = parsed.data.toLowerCase() as `0x${string}`;
      const challenge = req.session.walletLogin;
      if (!challenge || challenge.address !== normalizedAddress || challenge.expiresAt <= Date.now() ||
          challenge.message !== message || typeof signature !== "string" || !/^0x[0-9a-f]{130}$/i.test(signature)) {
        return res.status(401).json({ error: "Request a new sign-in message and sign it with your wallet." });
      }
      delete req.session.walletLogin;
      await new Promise<void>((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
      const verified = await verifyMessage({
        address: normalizedAddress, message: challenge.message, signature: signature as `0x${string}`,
      }).catch(() => false);
      if (!verified) return res.status(401).json({ error: "Invalid wallet signature" });

      // Find or create user by wallet address
      // Use wallet address as email identifier (wallet@wallet.com format)
      const walletEmail = `${normalizedAddress}@wallet.local`;
      let user = await storage.getUserByEmail(walletEmail);

      const owner = await storage.getMerchantByWalletAddress(normalizedAddress);
      if (challenge.linkTo) {
        if (!req.session.userId || challenge.linkTo !== req.session.merchantId) return res.status(401).json({error:"Sign in again."});
        if (owner || user) return res.status(409).json({error:"This wallet already belongs to another workspace."});
        const workspace = challenge.linkTo;
        const linked = await db.transaction(async tx => {
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${normalizedAddress}))`);
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${receivingKey(workspace)}))`);
          const [saved] = await tx.select().from(globalConfig).where(eq(globalConfig.key, receivingKey(workspace)));
          if (saved && saved.value.toLowerCase() !== normalizedAddress) return false;
          const existing = await tx.select({id:merchantTable.id}).from(merchantTable).where(eq(merchantTable.walletAddress, normalizedAddress));
          if (existing.length) return false;
          const updated = await tx.update(merchantTable).set({walletAddress:normalizedAddress})
            .where(and(eq(merchantTable.id,workspace),eq(merchantTable.userId,req.session.userId!),isNull(merchantTable.walletAddress))).returning({id:merchantTable.id});
          return updated.length === 1;
        });
        return linked ? res.json({linked:true}) : res.status(409).json({error:"This wallet or workspace is already linked."});
      }
      if (owner && !user) return res.status(409).json({error:"Sign in with the email for this workspace."});
      if (!user) {
        // NEW USER: signup is open; optional referral / invite code
        const { createHash } = await import("crypto");
        let invite: Awaited<ReturnType<typeof storage.getInviteCodeByHash>> | undefined;

        if (
          referralCodeRaw !== undefined &&
          referralCodeRaw !== null &&
          String(referralCodeRaw).trim() !== ""
        ) {
          const normalizedInviteCode = String(referralCodeRaw).toUpperCase().trim();
          if (!/^[A-Z0-9]{4,20}$/.test(normalizedInviteCode)) {
            return res.status(400).json({
              error: "Invalid referral code format. Code must be 4-20 alphanumeric characters.",
              errorType: "invalid_format",
            });
          }

          const codeHash = createHash("sha256").update(normalizedInviteCode).digest("hex");
          invite = await storage.getInviteCodeByHash(codeHash);

          if (!invite) {
            return res.status(400).json({
              error: "Invalid referral or invite code",
              errorType: "invalid",
            });
          }

          if (invite.expiresAt && new Date(invite.expiresAt) < new Date()) {
            return res.status(400).json({
              error: "This code has expired",
              errorType: "expired",
            });
          }

          const isMasterCode = invite.type === "MASTER";

          if (!isMasterCode) {
            if (invite.usedAt || invite.usedByUserId) {
              return res.status(400).json({
                error: "This code has already been used",
                errorType: "already_used",
              });
            }
          } else if (invite.maxUsages !== null && invite.usageCount >= invite.maxUsages) {
            return res.status(400).json({
              error: "This code has reached its maximum usage limit",
              errorType: "max_usages_reached",
            });
          }

          if (isMasterCode) {
            await storage.updateInviteCode(invite.id, {
              usageCount: (invite.usageCount || 0) + 1,
            });
          } else {
            await storage.updateInviteCode(invite.id, {
              usedAt: new Date(),
              usedByUserId: null,
              walletAddressUsed: normalizedAddress,
              usageCount: 1,
            });
          }
        }

        const hashedPassword = hashPassword(normalizedAddress);
        user = await storage.createUser({
          email: walletEmail,
          password: hashedPassword,
          name: `Wallet ${normalizedAddress.slice(0, 6)}...${normalizedAddress.slice(-4)}`,
        });

        if (invite && invite.type !== "MASTER") {
          await storage.updateInviteCode(invite.id, {
            usedByUserId: user.id,
          });
        }

        const merchant = await storage.createMerchant({
          userId: user.id,
          name: `${user.name}'s Business`,
          apiKey: legacyMerchantReference(),
          webhookSecret: generateWebhookSecret(),
          walletAddress: normalizedAddress,
        });

        await storage.createTreasuryBalance({
          merchantId: merchant.id,
          currency: "USDC",
          balance: "0",
        });

        await storage.createTreasuryBalance({
          merchantId: merchant.id,
          currency: "EURC",
          balance: "0",
        });

        await countReferral(req,null,true);
        let signupBonus: { days: number; kind: "referral_new_user" | "admin_invite" } | null = null;

        if (invite) {
          const { grantPremiumBonusDays } = await import("./services/premiumService.js");
          if (invite.type === "USER_GENERATED") {
            await grantPremiumBonusDays(merchant.id, 3, "referral_new_user");
            signupBonus = { days: 3, kind: "referral_new_user" };
            if (invite.createdByUserId) {
              const referrerMerchant = await storage.getMerchantByUserId(invite.createdByUserId);
              if (referrerMerchant && referrerMerchant.id !== merchant.id) {
                await grantPremiumBonusDays(referrerMerchant.id, 7, "referral_referrer");
              }
            }
          } else {
            await grantPremiumBonusDays(merchant.id, 30, "admin_invite");
            signupBonus = { days: 30, kind: "admin_invite" };
          }
        }

        await new Promise<void>((resolve, reject) => {
          req.session.regenerate((err) => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });
        });

        req.session.userId = user.id;
        req.session.merchantId = merchant.id;
        req.session.touch();

        await new Promise<void>((resolve, reject) => {
          req.session.save((err) => {
            if (err) reject(err);
            else resolve();
          });
        });

        res.json({
          user: { id: user.id, email: user.email, name: user.name },
          merchant: {
            id: merchant.id,
            name: merchant.name,
            walletAddress: merchant.walletAddress,
          },
          ...(signupBonus ? { signupBonus } : {}),
        });
      } else {
        // Existing user - get their merchant
        let merchant = await storage.getMerchantByUserId(user.id);

        if (!merchant) {
          // Create merchant if doesn't exist
          const newMerchant = await storage.createMerchant({
            userId: user.id,
            name: `${user.name}'s Business`,
            apiKey: legacyMerchantReference(),
            webhookSecret: generateWebhookSecret(),
            walletAddress: normalizedAddress,
          });

          if (!newMerchant) {
            return res.status(500).json({ error: "Failed to create merchant" });
          }

          merchant = newMerchant;

          // Create treasury balances
          await storage.createTreasuryBalance({
            merchantId: merchant.id,
            currency: "USDC",
            balance: "0",
          });

          await storage.createTreasuryBalance({
            merchantId: merchant.id,
            currency: "EURC",
            balance: "0",
          });
        } else {
          // Check if this wallet address is a secondary payment wallet (not the primary)
          if (merchant.walletAddress) {
            // If merchant has a primary wallet, verify login address matches it
            if (merchant.walletAddress.toLowerCase() !== normalizedAddress) {
              // Check if this address is in business_wallet_addresses (secondary wallet)
              const businessWallets = await storage.getBusinessWalletAddresses(merchant.walletAddress);
              const isSecondaryWallet = businessWallets.some(
                (w) => w.paymentWalletAddress.toLowerCase() === normalizedAddress
              );

              if (isSecondaryWallet) {
                return res.status(403).json({
                  error: "Secondary wallet addresses cannot be used for login. Please use your primary wallet address.",
                  requiresPrimaryWallet: true
                });
              }

              // If it's neither primary nor secondary, it's an unknown wallet
              return res.status(403).json({
                error: "This wallet address is not associated with your account. Please use your primary wallet address to login.",
                requiresPrimaryWallet: true
              });
            }
          } else {
            // Update wallet address if not set (first time setup)
            await storage.updateMerchant(merchant.id, { walletAddress: normalizedAddress });
            // Refresh merchant to get updated wallet address
            const updatedMerchant = await storage.getMerchant(merchant.id);
            if (updatedMerchant) {
              merchant = updatedMerchant;
            }
          }
        }

        if (!merchant) {
          return res.status(500).json({ error: "Failed to create or retrieve merchant" });
        }

        // Regenerate session ID to prevent session fixation attacks
        // This also ensures a fresh session is created
        await new Promise<void>((resolve, reject) => {
          req.session.regenerate((err) => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });
        });

        req.session.userId = user.id;
        req.session.merchantId = merchant.id;

        // Touch session to ensure it's marked as modified
        req.session.touch();

        // Ensure session is saved before sending response (critical for serverless)
        await new Promise<void>((resolve, reject) => {
          req.session.save((err) => {
            if (err) {
              console.error("❌ Error saving session:", err);
              reject(err);
            } else {
              console.log("✅ Session saved successfully:", {
                userId: req.session.userId,
                merchantId: req.session.merchantId,
                sessionID: req.sessionID,
              });
              resolve();
            }
          });
        });

        // Log cookie headers to verify they're being set
        const setCookieHeader = res.getHeader('Set-Cookie');
        console.log("🍪 Set-Cookie header:", setCookieHeader ? "Present" : "Missing");

        res.json({
          user: { id: user.id, email: user.email, name: user.name },
          merchant: merchant ? {
            id: merchant.id,
            name: merchant.name,
            walletAddress: merchant.walletAddress
          } : null,
        });
      }
    } catch (error: any) {
      console.error("Wallet login error:", error);
      // Provide more detailed error information for debugging
      const errorMessage = error?.message || "Unknown error";
      const isDatabaseError = errorMessage.includes("DATABASE_URL") ||
        errorMessage.includes("connection") ||
        errorMessage.includes("timeout") ||
        error?.code === "ECONNREFUSED" ||
        error?.code === "ETIMEDOUT";

      if (isDatabaseError) {
        res.status(500).json({
          error: "Database connection failed",
          message: "Unable to connect to the database. Please check your DATABASE_URL environment variable.",
          details: process.env.NODE_ENV === "development" ? errorMessage : undefined
        });
      } else {
        res.status(500).json({
          error: "Authentication failed",
          message: errorMessage,
          details: process.env.NODE_ENV === "development" ? error?.stack : undefined
        });
      }
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Logout failed" });
      }
      res.json({ success: true });
    });
  });

  // Combined dashboard summary endpoint - fetches all data in ONE call for speed
  app.get("/api/dashboard/summary", requireAuth, requireMerchant, async (req, res) => {
    try {
      const merchantId = req.session.merchantId!;

      // Parallel fetch all dashboard data
      const [payments, merchant, profile, feeEarnings] = await Promise.all([
        storage.getPayments(merchantId),
        storage.getMerchant(merchantId),
        storage.getMerchant(merchantId).then(m => m?.walletAddress ? storage.getMerchantProfile(m.walletAddress) : null),
        // Fee earnings calculation inline
        (async () => {
          try {
            const { ledgerEntries } = await import("../shared/schema.js");
            const { eq, and, sql } = await import("drizzle-orm");
            if (!db) return { earningsByCurrency: {}, totalEntries: 0 };

            const entries = await db.select()
              .from(ledgerEntries)
              .where(and(
                eq(ledgerEntries.merchantId, merchantId),
                eq(ledgerEntries.entryType, "fee")
              ))
              .limit(1000);

            const earningsByCurrency: Record<string, { total: string; entries: any[] }> = {};
            for (const entry of entries) {
              const currency = entry.currency || "USDC";
              if (!earningsByCurrency[currency]) {
                earningsByCurrency[currency] = { total: "0", entries: [] };
              }
              earningsByCurrency[currency].total = (
                parseFloat(earningsByCurrency[currency].total) + parseFloat(entry.amount)
              ).toString();
              earningsByCurrency[currency].entries.push(entry);
            }
            return { earningsByCurrency, totalEntries: entries.length };
          } catch {
            return { earningsByCurrency: {}, totalEntries: 0 };
          }
        })(),
      ]);

      res.json({
        payments: payments || [],
        merchant: merchant ? {
          id: merchant.id,
          status: merchant.status,
          name: merchant.name,
          walletAddress: merchant.walletAddress,
        } : null,
        profile: profile || null,
        feeEarnings,
        activated: !!profile?.activatedAt,
      });
    } catch (error) {
      console.error("Dashboard summary error:", error);
      res.status(500).json({ error: "Failed to load dashboard data" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    const merchant = req.session.merchantId
      ? await storage.getMerchant(req.session.merchantId)
      : null;

    res.json({
      user: { id: user.id, email: user.email, name: user.name },
      merchant: merchant ? {
        id: merchant.id,
        name: merchant.name,
        walletAddress: merchant.walletAddress,
        receivingAddress: await receivingAddress(merchant)
      } : null,
    });
  });

  app.get("/api/merchants", requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.status(404).json({ error: "No merchant found" });
    }

    const merchant = await storage.getMerchant(req.session.merchantId);
    if(!merchant)return res.status(404).json({error:"Merchant not found"});
    const {apiKey,webhookSecret,...workspace}=merchant;
    res.json({...workspace, receivingAddress: await receivingAddress(merchant)});
  });

  app.post("/api/merchant/receiving-address", requireAuth, requireMerchant, async (req, res) => {
    const address = parseReceivingAddress(req.body?.address);
    if (!req.is("application/json") || !address || req.body.confirmed !== true) {
      return res.status(400).json({error:"Confirm a valid, non-zero EVM address."});
    }
    const workspace = req.session.merchantId!;
    const key = receivingKey(workspace);
    try {
      const saved = await db.transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
        const [owner] = await tx.select({id:merchantTable.id}).from(merchantTable).where(and(
          eq(merchantTable.id, workspace), eq(merchantTable.userId, req.session.userId!), isNull(merchantTable.walletAddress)
        ));
        if (!owner) return false;
        const rows = await tx.insert(globalConfig).values({key, value: address}).onConflictDoNothing().returning({id:globalConfig.id});
        return rows.length === 1;
      });
      if (!saved) return res.status(409).json({error:"A receiving address is already set or the workspace is unavailable. Refresh to check."});
      return res.status(201).json({receivingAddress:address});
    } catch {
      return res.status(503).json({error:"Could not save the address. Please try again."});
    }
  });

  // Get merchant by wallet address (public endpoint for QR payments)
  app.get("/api/merchants/wallet/:walletAddress", async (req, res) => {
    try {
      const walletAddress = req.params.walletAddress.toLowerCase();
      const merchant = await storage.getMerchantByWalletAddress(walletAddress);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }
      res.json({id:merchant.id,name:merchant.name,walletAddress:merchant.walletAddress,logoUrl:merchant.logoUrl});
    } catch (error) {
      console.error("Get merchant by wallet error:", error);
      res.status(500).json({ error: "Failed to get merchant" });
    }
  });

  const brandKey = (merchantId:string) => "checkout-brand:" + merchantId;
  const readBrand = async (merchantId:string) =>
    parseBrand((await storage.getGlobalConfig(brandKey(merchantId)))?.value);

  app.get("/api/merchant/checkout-brand", requireAuth, requireMerchant, async (req,res)=>{
    res.json(await readBrand(req.session.merchantId!));
  });

  app.post("/api/merchant/checkout-brand", requireAuth, requireMerchant, async (req,res)=>{
    const parsed=checkoutBrandSchema.safeParse(req.body);
    if (!parsed.success || (parsed.data.enabled && !parsed.data.email)) {
      return res.status(400).json({error:"Provide a button color and customer support email."});
    }
    const id=req.session.merchantId!;
    if (parsed.data.enabled) {
      const merchant=await storage.getMerchant(id);
      if (!merchant?.walletAddress || !(await storage.getMerchantProfile(merchant.walletAddress))?.businessName) {
        return res.status(400).json({error:"Save your business profile first."});
      }
    }
    await storage.upsertGlobalConfig({key:brandKey(id), value:JSON.stringify(parsed.data),description:"Hosted checkout appearance"});
    res.json(parsed.data);
  });

  // Merchant Profile endpoints
  app.get("/api/merchant/profile", requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.status(404).json({ error: "No merchant found" });
    }

    const merchant = await storage.getMerchant(req.session.merchantId);
    if (!merchant || !merchant.walletAddress) {
      return res.status(404).json({ error: "Merchant wallet address not found" });
    }

    const profile = await storage.getMerchantProfile(merchant.walletAddress);
    res.json(profile || null);
  });

  // Upload merchant profile picture
  app.post("/api/merchant/profile/upload", requireAuth, upload.single("logo"), async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      // Check for Vercel Blob token
      const blobStoreToken = process.env.BLOB_READ_WRITE_TOKEN;
      if (!blobStoreToken) {
        console.error("BLOB_READ_WRITE_TOKEN not configured");
        return res.status(500).json({ error: "Blob storage not configured. Please set BLOB_READ_WRITE_TOKEN environment variable." });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const random = Math.round(Math.random() * 1E9);
      const extension = req.file.originalname.split('.').pop() || 'png';
      const filename = `merchant-${timestamp}-${random}.${extension}`;

      // Upload to Vercel Blob
      const blob = await put(filename, req.file.buffer, {
        access: 'public',
        token: blobStoreToken,
        contentType: req.file.mimetype,
        // Add image optimization - Vercel Blob automatically optimizes images
        addRandomSuffix: false,
      });

      // Update profile with new logo URL
      const existingProfile = await storage.getMerchantProfile(merchant.walletAddress);
      const profile = await storage.upsertMerchantProfile({
        walletAddress: merchant.walletAddress,
        businessName: existingProfile?.businessName || merchant.name,
        logoUrl: blob.url,
        defaultGasSponsorship: existingProfile?.defaultGasSponsorship ?? false,
      });

      res.json({
        logoUrl: blob.url,
        profile,
      });
    } catch (error: any) {
      console.error("Upload error:", error);
      if (error.message && error.message.includes("Invalid file type")) {
        return res.status(400).json({ error: error.message });
      }
      if (error.message && error.message.includes("BLOB_READ_WRITE_TOKEN")) {
        return res.status(500).json({ error: "Blob storage configuration error. Please contact support." });
      }
      res.status(500).json({ error: error.message || "Failed to upload image" });
    }
  });

  // Upload product image (for payment links) - converts PNG to WebP
  app.post("/api/payments/product-image", requireAuth, upload.single("image"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      // Check for Vercel Blob token
      const blobStoreToken = process.env.BLOB_READ_WRITE_TOKEN;
      if (!blobStoreToken) {
        console.error("BLOB_READ_WRITE_TOKEN not configured");
        return res.status(500).json({ error: "Blob storage not configured. Please set BLOB_READ_WRITE_TOKEN environment variable." });
      }

      // Convert image to WebP if it's PNG, otherwise keep original format
      let imageBuffer = req.file.buffer;
      let contentType = req.file.mimetype;
      let extension = 'webp';

      if (req.file.mimetype === 'image/png') {
        // Convert PNG to WebP
        imageBuffer = await sharp(req.file.buffer)
          .webp({ quality: 85 })
          .toBuffer();
        contentType = 'image/webp';
        extension = 'webp';
      } else if (req.file.mimetype === 'image/jpeg' || req.file.mimetype === 'image/jpg') {
        // Convert JPEG to WebP as well for consistency
        imageBuffer = await sharp(req.file.buffer)
          .webp({ quality: 85 })
          .toBuffer();
        contentType = 'image/webp';
        extension = 'webp';
      } else if (req.file.mimetype === 'image/webp') {
        // Already WebP, optimize it
        imageBuffer = await sharp(req.file.buffer)
          .webp({ quality: 85 })
          .toBuffer();
        extension = 'webp';
      } else {
        // For other formats (GIF, SVG), keep original but use appropriate extension
        const originalExt = req.file.originalname.split('.').pop() || 'png';
        extension = originalExt === 'svg' ? 'svg' : 'webp';
        if (extension !== 'svg') {
          // Try to convert to WebP
          try {
            imageBuffer = await sharp(req.file.buffer)
              .webp({ quality: 85 })
              .toBuffer();
            contentType = 'image/webp';
            extension = 'webp';
          } catch {
            // If conversion fails, use original
            imageBuffer = req.file.buffer;
          }
        }
      }

      // Generate unique filename
      const timestamp = Date.now();
      const random = Math.round(Math.random() * 1E9);
      const filename = `product-${timestamp}-${random}.${extension}`;

      // Upload to Vercel Blob
      const blob = await put(filename, imageBuffer, {
        access: 'public',
        token: blobStoreToken,
        contentType: contentType,
        addRandomSuffix: false,
      });

      res.json({
        url: blob.url,
      });
    } catch (error: any) {
      console.error("Product image upload error:", error);
      if (error.message && error.message.includes("Invalid file type")) {
        return res.status(400).json({ error: error.message });
      }
      if (error.message && error.message.includes("BLOB_READ_WRITE_TOKEN")) {
        return res.status(500).json({ error: "Blob storage configuration error. Please contact support." });
      }
      res.status(500).json({ error: error.message || "Failed to upload image" });
    }
  });

  const merchantProfileSchema = z.object({
    businessName: z.string().min(2, "Business name must be at least 2 characters").max(50, "Business name must be at most 50 characters").optional(),
    logoUrl: z.string().url().optional().or(z.literal("")),
    defaultGasSponsorship: z.coerce.boolean().optional(),
  });

  app.post("/api/merchant/profile", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const result = merchantProfileSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      const { businessName, logoUrl, defaultGasSponsorship } = result.data;

      const existingProfile = await storage.getMerchantProfile(merchant.walletAddress);

      // If businessName is provided and different from existing, don't allow direct change
      if (businessName && existingProfile?.businessName && businessName !== existingProfile.businessName) {
        return res.status(400).json({
          error: "Business name cannot be changed directly. Please submit a change request."
        });
      }

      // Use existing values if not provided
      const finalBusinessName = businessName || existingProfile?.businessName;
      const finalLogoUrl = logoUrl !== undefined ? (logoUrl || null) : existingProfile?.logoUrl || null;

      // If no profile exists and no businessName provided, require it
      if (!existingProfile && !finalBusinessName) {
        return res.status(400).json({
          error: "Business name is required when creating a new profile."
        });
      }

      const profile = await storage.upsertMerchantProfile({
        walletAddress: merchant.walletAddress,
        businessName: finalBusinessName!,
        logoUrl: finalLogoUrl,
        defaultGasSponsorship: defaultGasSponsorship !== undefined ? defaultGasSponsorship : existingProfile?.defaultGasSponsorship ?? false,
      });

      res.json(profile);
    } catch (error) {
      console.error("Profile update error:", error);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });

  // Request business name change
  app.post("/api/merchant/profile/request-name-change", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const { requestedName, reason } = req.body;
      if (!requestedName || typeof requestedName !== "string" || requestedName.trim().length < 2) {
        return res.status(400).json({ error: "Valid business name is required" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      const profile = await storage.getMerchantProfile(merchant.walletAddress);
      if (!profile || !profile.businessName) {
        return res.status(400).json({ error: "No existing business name to change" });
      }

      // Check if there's already a pending request
      const existingRequests = await storage.getBusinessNameChangeRequests(req.session.merchantId);
      const pendingRequest = existingRequests.find(r => r.status === "pending");
      if (pendingRequest) {
        return res.status(400).json({ error: "You already have a pending change request" });
      }

      const changeRequest = await storage.createBusinessNameChangeRequest({
        merchantId: req.session.merchantId,
        currentName: profile.businessName,
        requestedName: requestedName.trim(),
        reason: reason || null,
        status: "pending",
      });

      res.json(changeRequest);
    } catch (error) {
      console.error("Create change request error:", error);
      res.status(500).json({ error: "Failed to create change request" });
    }
  });

  // Public merchant profile endpoint - no auth required
  app.get("/api/merchant/public/:wallet", rateLimit, async (req, res) => {
    try {
      const walletAddress = req.params.wallet;

      // Validate wallet address format
      if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address format" });
      }

      const normalizedWallet = walletAddress.toLowerCase();

      // Get merchant profile
      const profile = await storage.getMerchantProfile(normalizedWallet);
      if (!profile) {
        return res.status(404).json({ error: "Merchant profile not found" });
      }

      // A manually supplied destination cannot borrow another merchant's profile.
      const merchant = await storage.getMerchantByWalletAddress(normalizedWallet);
      if (req.query.qr) {
        const id = z.string().uuid().safeParse(req.query.qr);
        const code = id.success ? await storage.getQRCode(id.data) : null;
        if (!code || code.merchantId !== merchant?.id) return res.status(404).json({error:"Merchant profile not found"});
      }
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      // Get all payments for stats calculation
      const allPayments = await storage.getPayments(merchant.id);
      const confirmedPayments = allPayments.filter((p) => p.status === "confirmed");

      // Calculate stats
      const totalVolume = confirmedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
      const totalTransactions = confirmedPayments.length;

      // Get active payment links (payments with status created/pending, not expired)
      const now = new Date();
      const activePaymentLinks = allPayments
        .filter((p) => {
          if (p.status !== "created" && p.status !== "pending") return false;
          if (p.expiresAt && new Date(p.expiresAt) < now) return false;
          return true;
        })
        .slice(0, 50) // Limit to 50 most recent
        .map((p) => ({
          id: p.id,
          title: p.description || `Payment ${p.id.slice(0, 8)}`,
          amount: p.amount,
          currency: p.currency,
          url: `/pay/${p.id}`,
        }));

      // Check verification status
      const { isMerchantVerified } = await import("./services/merchantVerification.js");
      const verified = await isMerchantVerified(merchant.id);

      // Return public data only
      res.json({
        wallet: normalizedWallet,
        business_name: profile.businessName,
        logo_url: profile.logoUrl || null,
        verified,
        created_at: profile.createdAt.toISOString(),
        stats: {
          total_volume: totalVolume.toFixed(2),
          total_transactions: totalTransactions,
        },
        payment_links: activePaymentLinks,
      });
    } catch (error) {
      console.error("Public merchant profile error:", error);
      res.status(500).json({ error: "Failed to fetch merchant profile" });
    }
  });

  // Business Activation Routes
  app.get("/api/business/activation-status", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      let profile, walletAddresses, isVerified = false;
      try {
        profile = await storage.getMerchantProfile(merchant.walletAddress);
        walletAddresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);

        // Also check if the merchant is verified
        const { isMerchantVerified } = await import("./services/merchantVerification.js");
        isVerified = await isMerchantVerified(req.session.merchantId);
      } catch (dbError: any) {
        console.error("Get activation status error:", dbError);
        // Return default values if database is unavailable
        return res.json({
          activated: false,
          activatedAt: null,
          country: null,
          businessType: null,
          walletAddressesCount: 0,
          hasRequiredFields: false,
          hasWalletAddresses: false,
          isVerified: false,
        });
      }

      // A merchant is considered activated if:
      // 1. They completed the full activation flow (has activatedAt, country, businessType, and wallet addresses)
      // 2. OR they are verified (minted the SBT badge) - verified merchants can use live mode
      const hasCompletedActivation = !!(
        profile?.activatedAt &&
        profile?.country &&
        profile?.businessType &&
        walletAddresses.length > 0 &&
        walletAddresses.length <= 3
      );

      // Allow live mode for verified merchants OR fully activated merchants
      const isActivated = hasCompletedActivation || isVerified;

      res.json({
        activated: isActivated,
        activatedAt: profile?.activatedAt || null,
        country: profile?.country || null,
        businessType: profile?.businessType || null,
        walletAddressesCount: walletAddresses.length,
        hasRequiredFields: !!(profile?.country && profile?.businessType),
        hasWalletAddresses: walletAddresses.length > 0,
        isVerified,
      });
    } catch (error) {
      console.error("Get activation status error:", error);
      res.status(500).json({ error: "Failed to get activation status" });
    }
  });

  const activateBusinessSchema = z.object({
    country: z.string().min(1, "Country is required"),
    businessType: z.enum(["unregistered", "registered", "nonprofit"], {
      errorMap: () => ({ message: "Business type must be unregistered, registered, or nonprofit" }),
    }),
    businessName: z.string().min(1, "Business name is required"),
    businessEmail: z.string().email("Invalid email address").min(1, "Business email is required"),
    businessCategory: z.string().min(1, "Business category is required"),
    logoUrl: z.preprocess(
      (val) => {
        // Convert empty string, null, or undefined to null
        if (val === "" || val === null || val === undefined) {
          return null;
        }
        return val;
      },
      z.union([z.string().url("Invalid logo URL"), z.null()]).optional()
    ),
    // Optional business address fields
    addressLine1: z.string().optional(),
    addressLine2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
  });

  app.post("/api/business/activate", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const result = activateBusinessSchema.safeParse(req.body);
      if (!result.success) {
        console.error("Activation validation error:", JSON.stringify(result.error.errors, null, 2));
        console.error("Request body:", JSON.stringify(req.body, null, 2));
        const firstError = result.error.errors[0];
        const errorMessage = firstError?.message || `Invalid ${firstError?.path.join('.') || 'input'}`;
        return res.status(400).json({ error: errorMessage });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      // Get existing profile or create new one
      const existingProfile = await storage.getMerchantProfile(merchant.walletAddress);

      // Check if wallet addresses exist
      const walletAddresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);
      if (walletAddresses.length === 0) {
        return res.status(400).json({ error: "Please add at least one wallet address before activating" });
      }

      // Use provided businessName or fallback to existing or merchant name
      const finalBusinessName = result.data.businessName || existingProfile?.businessName || merchant.name || "Business";

      // Use provided logoUrl or fallback to existing
      // Handle empty string as null
      const providedLogoUrl = result.data.logoUrl === "" || result.data.logoUrl === null ? null : result.data.logoUrl;
      const finalLogoUrl = providedLogoUrl !== undefined ? providedLogoUrl : (existingProfile?.logoUrl || null);

      const profile = await storage.upsertMerchantProfile({
        walletAddress: merchant.walletAddress,
        businessName: finalBusinessName,
        logoUrl: finalLogoUrl,
        country: result.data.country,
        businessType: result.data.businessType,
        activatedAt: new Date(),
        addressLine1: result.data.addressLine1,
        addressLine2: result.data.addressLine2,
        city: result.data.city,
        state: result.data.state,
        postalCode: result.data.postalCode,
      });

      // Update merchant email if provided
      if (result.data.businessEmail) {
        // Check if merchant has an account email to update
        // For now, we'll store it in a separate field if needed, or just log it
        // The email is already in the accounts table, so we might not need to update it here
        // But we can add it to metadata or a separate field if needed
        console.log("Business email provided:", result.data.businessEmail);
      }

      res.json({
        ...profile,
        activated: true,
      });
    } catch (error) {
      console.error("Activate business error:", error);
      res.status(500).json({ error: "Failed to activate business" });
    }
  });

  // Get wallet addresses
  app.get("/api/business/wallet-addresses", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      const walletAddresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);
      res.json(walletAddresses);
    } catch (error) {
      console.error("Get wallet addresses error:", error);
      res.status(500).json({ error: "Failed to get wallet addresses" });
    }
  });

  // Add wallet address
  const addWalletAddressSchema = z.object({
    paymentWalletAddress: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), {
      message: "Invalid wallet address format",
    }),
  });

  app.post("/api/business/wallet-addresses", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const result = addWalletAddressSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      const walletAddress = await storage.createBusinessWalletAddress({
        walletAddress: merchant.walletAddress,
        paymentWalletAddress: result.data.paymentWalletAddress,
      });

      res.json(walletAddress);
    } catch (error) {
      console.error("Add wallet address error:", error);
      const message = error instanceof Error ? error.message : "Failed to add wallet address";
      res.status(400).json({ error: message });
    }
  });

  // Delete wallet address
  app.delete("/api/business/wallet-addresses/:id", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      const deleted = await storage.deleteBusinessWalletAddress(req.params.id, merchant.walletAddress);
      if (!deleted) {
        return res.status(404).json({ error: "Wallet address not found" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Delete wallet address error:", error);
      res.status(500).json({ error: "Failed to delete wallet address" });
    }
  });

  // Set wallet address as primary payment wallet
  app.post("/api/business/wallet-addresses/:id/set-primary", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant || !merchant.walletAddress) {
        return res.status(404).json({ error: "Merchant wallet address not found" });
      }

      // Get the wallet address to set as primary
      const walletAddresses = await storage.getBusinessWalletAddresses(merchant.walletAddress);
      const walletToSet = walletAddresses.find((w) => w.id === req.params.id);

      if (!walletToSet) {
        return res.status(404).json({ error: "Wallet address not found" });
      }

      // Update merchant's walletAddress to the selected payment wallet address
      const updated = await storage.updateMerchant(merchant.id, {
        walletAddress: walletToSet.paymentWalletAddress.toLowerCase(),
      });

      if (!updated) {
        return res.status(500).json({ error: "Failed to update merchant wallet address" });
      }

      res.json({ success: true, walletAddress: updated.walletAddress });
    } catch (error) {
      console.error("Set primary wallet address error:", error);
      res.status(500).json({ error: "Failed to set primary wallet address" });
    }
  });

  app.get("/api/payments", sessionOnly, requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.json([]);
      }

      // Add pagination support (limit to 100 by default for faster loading)
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;

      const payments = await storage.getPayments(req.session.merchantId, limit, offset);
      res.json(payments);
    } catch (error: any) {
      console.error("Get payments error:", error);
      // Handle timeout errors gracefully
      if (error.message?.includes("timeout") || error.code === "ETIMEDOUT") {
        return res.status(504).json({
          error: "Request timeout",
          message: "The request took too long. Try reducing the limit parameter or contact support."
        });
      }
      res.status(500).json({ error: "Failed to get payments" });
    }
  });

  // IMPORTANT: These specific routes must come BEFORE the /:id route
  // to prevent Express from matching them as dynamic :id parameters

  // Get supported payment assets
  app.get("/api/payments/supported-assets", rateLimit, async (req, res) => {
    try {
      const { settlementCurrency, isTestnet } = req.query;

      if (!settlementCurrency) {
        return res.status(400).json({ error: "settlementCurrency is required" });
      }

      if (settlementCurrency !== "USDC" && settlementCurrency !== "EURC") {
        return res.status(400).json({ error: "Settlement currency must be USDC or EURC" });
      }

      const { getSupportedPaymentAssets } = await import("./services/bridgeService.js");
      const isTest = isTestnet === "true" || (Array.isArray(isTestnet) && isTestnet[0] === "true");

      const supportedAssets = getSupportedPaymentAssets(
        settlementCurrency as "USDC" | "EURC" | "USYC",
        isTest
      );

      res.json(supportedAssets);
    } catch (error) {
      console.error("Get supported assets error:", error);
      res.status(500).json({ error: "Failed to get supported assets" });
    }
  });

  // Get conversion estimate
  app.get("/api/payments/conversion-estimate", rateLimit, async (req, res) => {
    try {
      const { paymentAsset, settlementCurrency, amount, isTestnet } = req.query;

      if (!paymentAsset || !settlementCurrency || !amount) {
        return res.status(400).json({ error: "Missing required parameters" });
      }

      if (settlementCurrency !== "USDC" && settlementCurrency !== "EURC") {
        return res.status(400).json({ error: "Settlement currency must be USDC or EURC" });
      }

      const { estimateConversion, getSupportedPaymentAssets } = await import("./services/bridgeService.js");
      const isTest = isTestnet === "true" || (Array.isArray(isTestnet) && isTestnet[0] === "true");

      const estimate = estimateConversion(
        paymentAsset as string,
        settlementCurrency as "USDC" | "EURC" | "USYC",
        amount as string,
        isTest
      );

      // Get supported assets to determine steps
      const supportedAssets = getSupportedPaymentAssets(
        settlementCurrency as "USDC" | "EURC" | "USYC",
        isTest
      );
      const selectedAsset = supportedAssets.find(a => a.asset === paymentAsset);

      const steps: string[] = [];
      if (selectedAsset?.requiresSwap) {
        steps.push(`Swap to ${settlementCurrency} on source chain`);
      }
      if (selectedAsset?.requiresBridge) {
        steps.push("Bridge via Circle CCTP");
      }
      steps.push(`Settle ${settlementCurrency} on Arc Network`);

      res.json({
        ...estimate,
        steps,
      });
    } catch (error) {
      console.error("Conversion estimate error:", error);
      res.status(500).json({ error: "Failed to estimate conversion" });
    }
  });

  // Legacy endpoint for session-based auth (dashboard)
  // Public access allowed for checkout pages
  app.get("/api/payments/:id", async (req, res, next) => {
    res.setHeader("Cache-Control","no-store");
    // API-key reads go through merchant authentication and sandbox isolation.
    if (req.headers.authorization || req.headers["x-api-key"] || req.query.apiKey) return next();
    const payment = await storage.getPayment(req.params.id);
    if (!payment) {
      return res.status(404).json({ error: "Payment not found" });
    }

    // Anyone with the link may open a checkout, including a merchant paying another business.

    // Get merchant profile if merchantWallet is available
    let merchantProfile = null;
    if (payment.merchantWallet) {
      try {
        // Normalize wallet address to lowercase for lookup
        const normalizedWallet = (await storage.getMerchant(payment.merchantId))?.walletAddress?.toLowerCase();
        if (normalizedWallet) merchantProfile = await storage.getMerchantProfile(normalizedWallet);
        if (merchantProfile) {
          console.log(`Found merchant profile for ${normalizedWallet}:`, merchantProfile.businessName);
        } else {
          console.log(`No merchant profile found for ${normalizedWallet}`);
        }
      } catch (error) {
        console.error("Error fetching merchant profile:", error);
      }
    }

    let checkout = {};
    if (payment.status === "created" || payment.status === "pending") {
      try {
        checkout = await getCheckoutSpec(payment);
      } catch (error) {
        checkout = {
          checkoutUnavailableReason: error instanceof CheckoutError ? error.message : "The checkout could not be prepared.",
        };
      }
    }
    const brand = await readBrand(payment.merchantId).catch(()=>defaultBrand);
    const project = await checkoutProject(payment).catch(()=>null);
    const response = {
      ...payment,
      ...checkout,
      checkoutBrand: project?.brand ?? (brand.enabled && merchantProfile?.businessName ? brand : null),
      // The legal business stays visible next to the project's name.
      checkoutProject: project ? { domain: project.domain, soldBy: merchantProfile?.businessName ?? null } : null,
      explorerLink: payment.txHash ? getExplorerLink(payment.txHash, payment.isTest, payment.paymentChainId) : null,
      merchantProfile: merchantProfile || project ? {
        businessName: project?.name ?? merchantProfile!.businessName,
        logoUrl: project ? project.logoUrl : merchantProfile!.logoUrl,
        defaultGasSponsorship: merchantProfile?.defaultGasSponsorship ?? false,
      } : null,
    };

    res.json(response);
  });

  app.post("/api/payments", requireAuth, requireOwner, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const result = createPaymentSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const data = result.data;
      const {
        amount,
        currency,
        settlementCurrency,
        paymentAsset,
        paymentChainId,
        conversionPath,
        estimatedFees,
        description,
        customerEmail,
        expiresInMinutes,
        isTest,
        gasSponsored,
        merchantFeePercentage
      } = data;
      const metadata = (data as any).metadata; // Get metadata from parsed data

      // Debug: Log metadata if present
      if (metadata) {
        try {
          const parsed = JSON.parse(metadata);
          console.log('🔍 [POST /api/payments] Received metadata:', Object.keys(parsed));
          if (parsed.products) {
            console.log('✅ [POST /api/payments] Products in request:', parsed.products);
          }
        } catch (e) {
          console.error('❌ [POST /api/payments] Invalid metadata JSON:', e);
        }
      } else {
        console.log('⚠️ [POST /api/payments] No metadata in request');
      }

      // Get merchant to retrieve wallet address
      const merchant = await storage.getMerchant(req.session.merchantId);
      if (!merchant) {
        return res.status(404).json({ error: "Merchant not found" });
      }

      const recipient = await receivingAddress(merchant);
      if (!recipient) {
        return res.status(400).json({ error: "Merchant wallet address not set. Please configure your wallet address in settings." });
      }

      // Check merchant verification status (on-chain badge check)
      const { isMerchantVerified } = await import("./services/merchantVerification.js");
      const isVerified = await isMerchantVerified(req.session.merchantId);

      // Get updated merchant status (may have been updated by isMerchantVerified)
      const updatedMerchant = await storage.getMerchant(req.session.merchantId);
      const merchantStatus = updatedMerchant?.status || merchant.status || "demo";

      // Demo merchants can only create test payments (unless verified)
      if (!isVerified && merchantStatus !== "verified" && isTest === false) {
        return res.status(403).json({
          error: "Demo merchants can only create test payments. Complete business verification to create live payments."
        });
      }

      // Use payment service to create payment
      // Explicitly handle isTest: if undefined, default to true (test mode), otherwise use the provided value
      const { createPayment } = await import("./services/paymentService.js");
      const payment = await createPayment({
        merchantId: req.session.merchantId,
        projectId: await projectFor(req, data.projectId),
        amount,
        currency,
        settlementCurrency: settlementCurrency || currency,
        paymentAsset,
        paymentChainId,
        conversionPath,
        estimatedFees,
        description,
        customerEmail,
        merchantWallet: paymentChainId === 101 || paymentChainId === 103 ? data.solanaWallet || "" : recipient,
        expiresInMinutes,
        isTest: isTest !== undefined ? isTest : true, // Default to test mode only if not provided
        gasSponsored: gasSponsored || false,
        merchantFeePercentage,
        metadata, // Include metadata (e.g., product images)
      });

      // Send payment link email to customer if opted in
      if (customerEmail && metadata) {
        try {
          const parsedMeta = JSON.parse(metadata);
          if (parsedMeta.sendPaymentEmail) {
            const { sendPaymentLinkEmail } = await import("./services/emailService.js");
            sendPaymentLinkEmail(req.session.merchantId, {
              id: payment.id,
              amount: payment.amount,
              currency: payment.currency,
              customerEmail,
              description: payment.description || undefined,
              sendEmail: true,
            }).catch((error) => {
              console.error("Failed to send payment link email:", error);
              // Don't throw - email failures should not affect payment creation
            });
          }
        } catch (e) {
          // Invalid metadata JSON, skip email
        }
      }

      res.json(payment);
    } catch (error) {
      if (error instanceof CheckoutError || error instanceof ProjectError) return res.status(error.status).json({error:error.message});
      console.error("Create payment error:", error);
      res.status(500).json({ error: "Failed to create payment" });
    }
  });

  // Generate QR code for payment
  app.get("/api/payments/:id/qr", rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      const payment = await storage.getPayment(id);

      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }

      // Get base URL from environment or request
      const baseUrl = publicOrigin();

      const { generatePaymentQRCodes } = await import("./services/qrService.js");
      const qrCodes = await generatePaymentQRCodes(payment.id, baseUrl);

      res.json({
        paymentId: payment.id,
        deepLink: `${baseUrl}/checkout/${encodeURIComponent(payment.id)}`,
        checkoutUrl: `${baseUrl}/checkout/${payment.id}`,
        qrCodeDeepLink: qrCodes.deepLink,
        qrCodeFallback: qrCodes.fallback,
      });
    } catch (error) {
      console.error("Generate QR code error:", error);
      res.status(500).json({ error: "Failed to generate QR code" });
    }
  });

  app.post("/api/payments/:id/confirm", requireAuth, async (req, res) => {
    try {
      const payment = await storage.getPayment(req.params.id);
      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }

      if (payment.merchantId !== req.session.merchantId) {
        return res.status(403).json({ error: "Access denied" });
      }

      if (!payment.txHash || !payment.payerWallet) {
        return res.status(409).json({ error: "A submitted checkout transfer is required." });
      }
      const { confirmPayment } = await import("./services/paymentService.js");
      const updatedPayment = await confirmPayment(payment.id, payment.txHash, payment.payerWallet);
      res.json(updatedPayment);
    } catch (error) {
      if (error instanceof CheckoutError) return res.status(error.status).json({ error: error.message });
      console.error("Confirm payment error:", error);
      res.status(500).json({ error: "Failed to confirm payment" });
    }
  });

  app.get("/api/invoices", requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.json([]);
    }

    const invoices = await storage.getInvoices(req.session.merchantId);

    // Also get confirmed payments without invoices and create invoices for them
    const payments = await storage.getPayments(req.session.merchantId);
    const confirmedPayments = payments.filter(
      (p) => p.status === "confirmed" && p.customerEmail
    );

    // Create invoices for payments that don't have invoices yet
    for (const payment of confirmedPayments) {
      const hasInvoice = invoices.some((inv) => inv.paymentId === payment.id);
      if (!hasInvoice && payment.customerEmail) {
        try {
          const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}-${payment.id.slice(0, 8).toUpperCase()}`;
          const invoice = await storage.createInvoice({
            merchantId: payment.merchantId,
            paymentId: payment.id,
            invoiceNumber,
            amount: payment.amount,
            currency: payment.currency,
            customerEmail: payment.customerEmail,
            customerName: undefined,
            description: payment.description || `Payment for ${payment.amount} ${payment.currency}`,
            status: "paid",
          });
          invoices.push(invoice);
        } catch (error) {
          console.error("Failed to create invoice from payment:", error);
        }
      }
    }

    res.json(invoices);
  });

  app.post("/api/invoices", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const result = createInvoiceSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const { amount, currency, customerEmail, customerName, description, dueDate, sendInvoiceEmail } = result.data;
      const isTest = result.data.isTest ?? true;
      const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}`;

      // An invoice is only useful if the customer can pay it, so attach a checkout up front.
      const merchant = await storage.getMerchant(req.session.merchantId);
      const recipient = merchant ? await receivingAddress(merchant) : null;
      if (!merchant || !recipient) {
        return res.status(400).json({ error: "Add a receiving address in Settings before sending an invoice." });
      }
      if (!isTest) {
        const { isMerchantVerified } = await import("./services/merchantVerification.js");
        if (!(await isMerchantVerified(req.session.merchantId)) && merchant.status !== "verified") {
          return res.status(403).json({ error: "Complete business verification to send live invoices." });
        }
      }
      const { createPayment } = await import("./services/paymentService.js");
      const { INVOICE_CHECKOUT_MINUTES } = await import("./routes/invoices.js");
      const checkout = await createPayment({
        merchantId: req.session.merchantId,
        amount,
        currency,
        settlementCurrency: currency,
        description: description ? `${invoiceNumber} · ${description}` : invoiceNumber,
        customerEmail,
        merchantWallet: recipient,
        expiresInMinutes: INVOICE_CHECKOUT_MINUTES,
        isTest,
      });

      const invoice = await storage.createInvoice({
        merchantId: req.session.merchantId,
        invoiceNumber,
        amount,
        currency,
        customerEmail,
        customerName,
        description,
        dueDate: dueDate ? new Date(dueDate) : null,
        status: "sent",
        paymentId: checkout.id,
      });

      // Send invoice email if opted in (non-blocking)
      if (sendInvoiceEmail && invoice) {
        const { sendInvoiceReceiptEmail } = await import("./services/emailService.js");
        sendInvoiceReceiptEmail(invoice.merchantId, {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          customerEmail: invoice.customerEmail,
          amount: invoice.amount,
          currency: invoice.currency,
          sendEmail: true, // Explicitly pass opt-in flag
          kind: "sent",
        }).catch((error) => {
          console.error("Failed to send invoice email:", error);
        });
      }

      res.json(invoice);
    } catch (error) {
      console.error("Create invoice error:", error);
      res.status(500).json({ error: "Failed to create invoice" });
    }
  });

  app.post("/api/invoices/:id/mark-paid", requireAuth, async (req, res) => {
    try {
      const invoice = await storage.getInvoice(req.params.id);
      if (!invoice) {
        return res.status(404).json({ error: "Invoice not found" });
      }

      if (invoice.merchantId !== req.session.merchantId) {
        return res.status(403).json({ error: "Access denied" });
      }

      const updatedInvoice = await storage.updateInvoice(invoice.id, {
        status: "paid",
      });

      // Dispatch invoice.paid webhook
      if (updatedInvoice) {
        const { dispatchWebhook } = await import("./services/webhookService.js");
        dispatchWebhook(invoice.merchantId, "invoice.paid", {
          type: "invoice.paid",
          data: {
            id: updatedInvoice.id,
            invoiceNumber: updatedInvoice.invoiceNumber,
            amount: updatedInvoice.amount,
            currency: updatedInvoice.currency,
            status: "paid",
            customerEmail: updatedInvoice.customerEmail,
            customerName: updatedInvoice.customerName,
            paymentId: updatedInvoice.paymentId,
          },
        }).catch(console.error);

        // Send invoice receipt email only if invoice was created with email flag
        // Note: Since invoices don't have metadata, we send email when marked paid
        // (This is a receipt email, so it makes sense to send when paid)
        const { sendInvoiceReceiptEmail } = await import("./services/emailService.js");
        sendInvoiceReceiptEmail(invoice.merchantId, {
          id: updatedInvoice.id,
          invoiceNumber: updatedInvoice.invoiceNumber,
          customerEmail: updatedInvoice.customerEmail,
          amount: updatedInvoice.amount,
          currency: updatedInvoice.currency,
          sendEmail: true, // Send receipt when marked paid
        }).catch((error) => {
          console.error("Failed to send invoice receipt email:", error);
        });
      }

      res.json(updatedInvoice);
    } catch (error) {
      console.error("Mark invoice paid error:", error);
      res.status(500).json({ error: "Failed to mark invoice as paid" });
    }
  });

  // Webhook subscriptions (session-based for admin portal)
  app.get("/api/webhooks/subscriptions", sessionOnly, requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.json([]);
      }

      const subscriptions = await storage.getWebhookSubscriptions(req.session.merchantId);
      res.json(
        subscriptions.map((sub) => ({
          id: sub.id,
          url: sub.url,
          events: sub.events,
          active: sub.active,
          projectId: sub.projectId,
          createdAt: sub.createdAt,
          // Don't return secret for security
        }))
      );
    } catch (error) {
      console.error("Get webhook subscriptions error:", error);
      res.status(500).json({ error: "Failed to get webhook subscriptions" });
    }
  });

  app.post("/api/webhooks/subscriptions", sessionOnly, requireAuth, requireOwner, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { url, events } = req.body;

      if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "URL is required" });
      }

      if (!events || !Array.isArray(events) || events.length === 0) {
        return res.status(400).json({ error: "At least one event type is required" });
      }

      const problem = publicUrlProblem(url);
      if (problem) return res.status(400).json({ error: problem });

      const subscription = await storage.createWebhookSubscription({
        merchantId: req.session.merchantId,
        projectId: await projectFor(req, req.body.projectId),
        url,
        events,
        secret: generateWebhookSecret(),
        active: true,
      });

      res.json({
        id: subscription.id,
        url: subscription.url,
        events: subscription.events,
        active: subscription.active,
        createdAt: subscription.createdAt,
        secret: subscription.secret, // Return secret only on creation
      });
    } catch (error) {
      if (error instanceof ProjectError) return res.status(error.status).json({ error: error.message });
      console.error("Create webhook subscription error:", error);
      res.status(500).json({ error: "Failed to create webhook subscription" });
    }
  });

  app.delete("/api/webhooks/subscriptions/:id", sessionOnly, requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const subscription = await storage.getWebhookSubscription(req.params.id);
      if (!subscription || subscription.merchantId !== req.session.merchantId) {
        return res.status(404).json({ error: "Webhook subscription not found" });
      }

      await storage.deleteWebhookSubscription(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete webhook subscription error:", error);
      res.status(500).json({ error: "Failed to delete webhook subscription" });
    }
  });

  app.get("/api/webhooks/events", sessionOnly, requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.json([]);
    }

    const events = await storage.getWebhookEvents(req.session.merchantId);
    res.json(events);
  });

  // Customer Portal Routes (wallet-based auth)
  app.get("/api/customer/subscriptions", async (req, res) => {
    try {
      const walletAddress = req.query.walletAddress as string;
      if (!walletAddress || !walletAddress.startsWith("0x")) {
        return res.status(400).json({ error: "Valid wallet address required" });
      }

      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const { subscriptions: subscriptionsTable } = await import("../shared/schema.js");
      const { eq, and, inArray } = await import("drizzle-orm");

      // Get subscriptions by customer wallet
      const normalizedWallet = walletAddress.toLowerCase();
      const customerSubscriptions = await db
        .select()
        .from(subscriptionsTable)
        .where(
          and(
            eq(subscriptionsTable.customerWallet, normalizedWallet),
            inArray(subscriptionsTable.status, ["active", "paused"])
          )
        );

      res.json(customerSubscriptions);
    } catch (error) {
      console.error("Get customer subscriptions error:", error);
      res.status(500).json({ error: "Failed to get subscriptions" });
    }
  });

  app.get("/api/customer/invoices", async (req, res) => {
    try {
      const walletAddress = req.query.walletAddress as string;
      if (!walletAddress || !walletAddress.startsWith("0x")) {
        return res.status(400).json({ error: "Valid wallet address required" });
      }

      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const { payments: paymentsTable, invoices: invoicesTable } = await import("../shared/schema.js");
      const { eq, inArray, desc } = await import("drizzle-orm");

      // Get invoices for payments made by this wallet
      const normalizedWallet = walletAddress.toLowerCase();
      const customerPayments = await db
        .select({ id: paymentsTable.id })
        .from(paymentsTable)
        .where(eq(paymentsTable.payerWallet, normalizedWallet));

      const paymentIds = customerPayments.map((p) => p.id);
      if (paymentIds.length === 0) {
        return res.json([]);
      }

      const customerInvoices = await db
        .select()
        .from(invoicesTable)
        .where(inArray(invoicesTable.paymentId, paymentIds))
        .orderBy(desc(invoicesTable.createdAt));

      res.json(customerInvoices);
    } catch (error) {
      console.error("Get customer invoices error:", error);
      res.status(500).json({ error: "Failed to get invoices" });
    }
  });

  app.get("/api/customer/payments", async (req, res) => {
    try {
      const walletAddress = req.query.walletAddress as string;
      if (!walletAddress || !walletAddress.startsWith("0x")) {
        return res.status(400).json({ error: "Valid wallet address required" });
      }

      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const { payments: paymentsTable } = await import("../shared/schema.js");
      const { eq, desc } = await import("drizzle-orm");

      const normalizedWallet = walletAddress.toLowerCase();
      const customerPayments = await db
        .select()
        .from(paymentsTable)
        .where(eq(paymentsTable.payerWallet, normalizedWallet))
        .orderBy(desc(paymentsTable.createdAt))
        .limit(100);

      res.json(customerPayments);
    } catch (error) {
      console.error("Get customer payments error:", error);
      res.status(500).json({ error: "Failed to get payments" });
    }
  });

  app.post("/api/customer/subscriptions/:id/cancel", async (req, res) => {
    try {
      const { id } = req.params;
      const walletAddress = req.query.walletAddress as string || req.body.walletAddress as string;
      if (!walletAddress || !walletAddress.startsWith("0x")) {
        return res.status(400).json({ error: "Valid wallet address required" });
      }

      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const { subscriptions: subscriptionsTable } = await import("../shared/schema.js");
      const { eq, and } = await import("drizzle-orm");

      const normalizedWallet = walletAddress.toLowerCase();
      const [subscription] = await db
        .select()
        .from(subscriptionsTable)
        .where(
          and(
            eq(subscriptionsTable.id, id),
            eq(subscriptionsTable.customerWallet, normalizedWallet)
          )
        )
        .limit(1);

      if (!subscription) {
        return res.status(404).json({ error: "Subscription not found" });
      }

      if (subscription.status !== "active") {
        return res.status(400).json({ error: "Subscription is not active" });
      }

      // Cancel subscription
      await db
        .update(subscriptionsTable)
        .set({
          status: "canceled",
          canceledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(subscriptionsTable.id, id));

      res.json({ success: true });
    } catch (error) {
      console.error("Cancel subscription error:", error);
      res.status(500).json({ error: "Failed to cancel subscription" });
    }
  });

  // Test webhook endpoint (ping)
  app.post("/api/webhooks/subscriptions/:id/test", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const subscription = await storage.getWebhookSubscription(req.params.id);
      if (!subscription || subscription.merchantId !== req.session.merchantId) {
        return res.status(404).json({ error: "Webhook subscription not found" });
      }

      const { sendTestWebhook } = await import("./services/webhookService.js");
      const { delivered, reason } = await sendTestWebhook(subscription);
      res.json({ success: delivered, message: delivered ? "Your server accepted the test." : reason });
    } catch (error) {
      console.error("Test webhook error:", error);
      res.status(500).json({ error: "Failed to send test webhook" });
    }
  });

  app.get("/api/treasury", requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.json([]);
    }

    const balances = await storage.getTreasuryBalances(req.session.merchantId);
    res.json(balances);
  });

  app.post("/api/treasury/rebalance", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      // Get all confirmed payments for this merchant
      const allPayments = await storage.getPayments(req.session.merchantId);
      const confirmedPayments = allPayments.filter((p) => p.status === "confirmed");

      // Group by currency and calculate totals
      const balanceByCurrency: Record<string, number> = {};
      for (const payment of confirmedPayments) {
        const currency = payment.currency || "USDC";
        const amount = parseFloat(payment.amount);
        balanceByCurrency[currency] = (balanceByCurrency[currency] || 0) + amount;
      }

      // Update or create treasury balances
      const updatedBalances = [];
      for (const [currency, totalAmount] of Object.entries(balanceByCurrency)) {
        let treasuryBalance = await storage.getTreasuryBalance(req.session.merchantId, currency);

        if (treasuryBalance) {
          await storage.updateTreasuryBalance(treasuryBalance.id, {
            balance: totalAmount.toString(),
          });
          treasuryBalance = await storage.getTreasuryBalance(req.session.merchantId, currency);
        } else {
          treasuryBalance = await storage.createTreasuryBalance({
            merchantId: req.session.merchantId,
            currency,
            balance: totalAmount.toString(),
          });
        }

        if (treasuryBalance) {
          updatedBalances.push(treasuryBalance);
        }
      }

      // Also handle currencies that might have balances but no recent payments
      const existingBalances = await storage.getTreasuryBalances(req.session.merchantId);
      for (const balance of existingBalances) {
        if (!balanceByCurrency[balance.currency]) {
          // Keep existing balance if no payments for this currency
          updatedBalances.push(balance);
        }
      }

      res.json({ success: true, balances: updatedBalances });
    } catch (error) {
      console.error("Rebalance error:", error);
      res.status(500).json({ error: "Failed to rebalance" });
    }
  });

  app.get("/api/stats", requireAuth, async (req, res) => {
    if (!req.session.merchantId) {
      return res.json({
        totalVolume: "0",
        totalPayments: 0,
        successRate: 100,
        avgSettlement: 0,
      });
    }

    const payments = await storage.getPayments(req.session.merchantId);
    const successfulPayments = payments.filter((p) => p.status === "confirmed");

    const totalVolume = successfulPayments.reduce(
      (sum, p) => sum + parseFloat(p.amount),
      0
    );

    const avgSettlement =
      successfulPayments.length > 0
        ? successfulPayments.reduce((sum, p) => sum + (p.settlementTime || 0), 0) /
        successfulPayments.length
        : 0;

    res.json({
      totalVolume: totalVolume.toFixed(2),
      totalPayments: payments.length,
      successRate:
        payments.length > 0
          ? Math.round((successfulPayments.length / payments.length) * 100)
          : 100,
      avgSettlement: Math.round(avgSettlement),
    });
  });

  // Health check endpoint
  app.get("/healthz", async (_req, res) => {
    try {
      // Verify database connection
      const client = await pool.connect();
      try {
        await client.query("SELECT 1");
      } finally {
        client.release();
      }

      // Get version from package.json
      let version = "unknown";
      try {
        const pkg = await import("../package.json");
        version = pkg.version || "unknown";
      } catch {
        // Ignore if package.json not available
      }

      res.json({
        status: "ok",
        db: "connected",
        version,
      });
    } catch {
      res.status(503).json({ status: "error", db: "disconnected" });
    }
  });

  // Register new payment, refund, and webhook routes
  registerPaymentRoutes(app);

  // Register invoice routes
  const { registerInvoiceRoutes } = await import("./routes/invoices.js");
  registerInvoiceRoutes(app);
  registerRefundRoutes(app);
  registerWebhookRoutes(app);
  registerVerificationRoutes(app);
  registerProofRoutes(app);
  registerQRCodeRoutes(app);
  registerApiKeyRoutes(app);
  registerProductRoutes(app);
  registerProjectRoutes(app);
  registerBridgeRoutes(app);

  // Register invite routes
  const { registerInviteRoutes } = await import("./routes/invites.js");
  registerInviteRoutes(app);

  // Register new Phase 2 routes
  const { registerFxQuoteRoutes } = await import("./routes/fxQuotes.js");
  const { registerSettlementRoutes } = await import("./routes/settlement.js");
  registerFxQuoteRoutes(app);
  registerSettlementRoutes(app);

  // Register Phase 3 routes
  const { registerSubscriptionRoutes } = await import("./routes/subscriptions.js");
  const { registerPayoutRoutes } = await import("./routes/payouts.js");
  const { registerFeeRoutes } = await import("./routes/fees.js");
  const { registerPremiumRoutes } = await import("./routes/premium.js");
  const { registerAIAssistantRoutes } = await import("./routes/aiAssistant.js");
  registerSubscriptionRoutes(app);
  registerPayoutRoutes(app);
  registerFeeRoutes(app);
  registerPremiumRoutes(app);
  registerAIAssistantRoutes(app);
  registerAIAssistantRoutes(app);

  // Start background payment checker (legacy)
  if (!(process.env.HOST === "127.0.0.1" && process.env.LOCAL_PREVIEW === "1")) {
  startPaymentChecker();

  // Start transaction watcher (enhanced polling with exponential backoff)
  startTxWatcher();

  // Start subscription scheduler (Phase 3)
  if (FEATURE_FLAGS.subscriptionsEnabled) {
    const { processSubscriptionSchedules } = await import("./services/subscriptionService.js");
    setInterval(() => {
      processSubscriptionSchedules().catch(console.error);
    }, 60 * 60 * 1000); // Run every hour
    console.log("Subscription scheduler started (runs every hour)");
  }

  // Start premium expiry failsafe cron job (runs every 15 minutes)
  const { findExpiredPremiumMerchants, expirePremium } = await import("./services/premiumService.js");
  setInterval(() => {
    findExpiredPremiumMerchants()
      .then((merchantIds) => {
        if (merchantIds.length > 0) {
          console.log(`[Premium Cron] Found ${merchantIds.length} expired premium merchants`);
          return Promise.all(merchantIds.map(id => expirePremium(id).catch(console.error)));
        }
      })
      .catch(console.error);
  }, 15 * 60 * 1000); // Run every 15 minutes
  console.log("Premium expiry cron job started (runs every 15 minutes)");

  // Start invite code cleanup job
  const { startInviteCleanupJob } = await import("./services/inviteService.js");
  startInviteCleanupJob();
  }

  // Get current gas price (Gwei) from ArcScan API
  app.get("/api/gas-price", rateLimit, async (_req, res) => {
    for (const url of new Set([ARC_RPC_URL,arcNetwork(ARC_CHAIN_ID).rpc])) {
      try {
        const response = await fetch(url, {
          method: "POST", signal: AbortSignal.timeout(4000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc:"2.0", method:"eth_gasPrice", params:[], id:1 }),
        });
        if (!response.ok) continue;
        const { result } = await response.json();
        if (!/^0x[0-9a-f]+$/i.test(result)) continue;
        return res.json({gasPrice:(Number(BigInt(result))/1e9).toFixed(2),unit:"Gwei"});
      } catch { /* Try the public RPC on the same Arc network. */ }
    }
    res.status(503).json({error:"Gas quote unavailable."});
  });

  // Notification endpoints
  app.get("/api/notifications", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.json([]);
      }

      const notifications = await storage.getNotifications(req.session.merchantId);
      res.json(notifications);
    } catch (error) {
      console.error("Get notifications error:", error);
      res.status(500).json({ error: "Failed to get notifications" });
    }
  });

  app.get("/api/notifications/unread-count", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.json({ count: 0 });
      }

      const count = await storage.getUnreadNotificationsCount(req.session.merchantId);
      res.json({ count });
    } catch (error) {
      console.error("Get unread notifications count error:", error);
      res.status(500).json({ error: "Failed to get unread notifications count" });
    }
  });

  app.post("/api/notifications/:id/read", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      const notification = await storage.markNotificationAsRead(req.params.id, req.session.merchantId);
      if (!notification) {
        return res.status(404).json({ error: "Notification not found" });
      }

      res.json(notification);
    } catch (error) {
      console.error("Mark notification as read error:", error);
      res.status(500).json({ error: "Failed to mark notification as read" });
    }
  });

  app.post("/api/notifications/mark-all-read", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      await storage.markAllNotificationsAsRead(req.session.merchantId);
      res.json({ success: true });
    } catch (error) {
      console.error("Mark all notifications as read error:", error);
      res.status(500).json({ error: "Failed to mark all notifications as read" });
    }
  });

  app.delete("/api/notifications/clear", requireAuth, async (req, res) => {
    try {
      if (!req.session.merchantId) {
        return res.status(400).json({ error: "No merchant associated with account" });
      }

      await storage.clearAllNotifications(req.session.merchantId);
      res.json({ success: true });
    } catch (error) {
      console.error("Clear notifications error:", error);
      res.status(500).json({ error: "Failed to clear notifications" });
    }
  });

  return httpServer;
}
