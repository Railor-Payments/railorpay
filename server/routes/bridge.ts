/**
 * Bridge Routes
 * Handles CCTP bridge operations using Circle Bridge Kit
 */

import type { Express, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { storage } from "../storage.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { estimateBridge, isValidCCTPRoute } from "../services/bridgeService.js";
import { estimateCCTPBridge } from "../services/cctpService.js";
import { validateRoute } from "../lib/bridge/routeValidation.js";
import { getBridgeMode, hasCircleWalletsConfig } from "../lib/bridge/modes.js";
import { executeCircleWalletsBridge, retryCircleWalletsBridge } from "../lib/bridge/circleWalletsBridge.js";
import { AppError } from "../lib/bridge/appError.js";

/**
 * Session-based authentication middleware for dashboard routes
 */
function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

/** These routes send money from Railor Pay's own Circle wallets, so only an administrator may use them. */
async function requirePlatform(req: Request, res: Response, next: NextFunction) {
  const admin = req.session?.adminId ? await storage.getAdminUser(req.session.adminId).catch(() => undefined) : undefined;
  if (!admin?.active || admin.role !== "SUPER_ADMIN") return res.status(403).json({ error: "Connect your own wallet to move funds." });
  next();
}

const bridgeEstimateSchema = z.object({
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be positive"),
  currency: z.enum(["USDC", "EURC", "USYC"]),
  fromChainId: z.number().int().positive(),
  toChainId: z.number().int().positive(),
  isTestnet: z.boolean().optional(),
});

const bridgeInitiateSchema = z.object({
  amount: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, "Amount must be positive"),
  currency: z.enum(["USDC", "EURC", "USYC"]),
  fromChainId: z.number().int().positive(),
  toChainId: z.number().int().positive(),
  fromAddress: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), "Invalid from address"),
  toAddress: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), "Invalid to address"),
  isTestnet: z.boolean().optional(),
});

export function registerBridgeRoutes(app: Express) {
  // Validate route
  app.post("/api/bridge/validate", requireAuth, rateLimit, async (req, res) => {
    try {
      const result = bridgeEstimateSchema.safeParse({
        ...req.body,
        fromChainId: parseInt(req.body.fromChainId),
        toChainId: parseInt(req.body.toChainId),
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const isTestnet = result.data.isTestnet ?? true;

      try {
        const validation = validateRoute({
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          currency: result.data.currency,
          isTestnet,
        });

        res.json({
          ok: true,
          mode: validation.mode,
          supported: validation.supported,
          hasCircleWallets: hasCircleWalletsConfig(),
        });
      } catch (error) {
        if (error instanceof AppError) {
          return res.status(400).json({
            ok: false,
            error: error.userMessage,
            code: error.code,
            hasCircleWallets: hasCircleWalletsConfig(),
          });
        }
        throw error;
      }
    } catch (error) {
      console.error("Bridge validation error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to validate bridge route";
      res.status(500).json({ error: errorMessage });
    }
  });

  // Estimate bridge
  app.post("/api/bridge/estimate", requireAuth, rateLimit, async (req, res) => {
    try {
      const result = bridgeEstimateSchema.safeParse({
        ...req.body,
        fromChainId: parseInt(req.body.fromChainId),
        toChainId: parseInt(req.body.toChainId),
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const isTestnet = result.data.isTestnet ?? true;

      // Validate route first
      try {
        validateRoute({
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          currency: result.data.currency,
          isTestnet,
        });
      } catch (error) {
        if (error instanceof AppError) {
          return res.status(400).json({
            error: error.userMessage,
            code: error.code,
            hasCircleWallets: hasCircleWalletsConfig(),
          });
        }
        throw error;
      }

      const estimate = await estimateBridge({
        amount: result.data.amount,
        currency: result.data.currency,
        fromChainId: result.data.fromChainId,
        toChainId: result.data.toChainId,
        fromAddress: "0x0000000000000000000000000000000000000000" as `0x${string}`, // Placeholder
        toAddress: "0x0000000000000000000000000000000000000000" as `0x${string}`, // Placeholder
        isTestnet,
      });

      // Add mode info
      const mode = getBridgeMode({
        sourceChain: result.data.fromChainId,
        isTestnet,
      });

      res.json({
        ...estimate,
        mode,
        hasCircleWallets: hasCircleWalletsConfig(),
      });
    } catch (error) {
      console.error("Bridge estimate error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to estimate bridge";
      res.status(500).json({ error: errorMessage });
    }
  });

  // Execute bridge using Circle Wallets (server-side)
  app.post("/api/bridge/circle-wallets", requirePlatform, rateLimit, async (req, res) => {
    try {
      const result = bridgeInitiateSchema.safeParse({
        ...req.body,
        fromChainId: parseInt(req.body.fromChainId),
        toChainId: parseInt(req.body.toChainId),
      });

      if (!result.success) {
        const firstError = result.error.errors[0];
        return res.status(400).json({ 
          error: firstError.message || `Missing required field: ${firstError.path.join('.')}` 
        });
      }

      const isTestnet = result.data.isTestnet ?? true;

      // Validate route
      try {
        validateRoute({
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          currency: result.data.currency,
          isTestnet,
        });
      } catch (error) {
        if (error instanceof AppError) {
          return res.status(400).json({
            error: error.userMessage,
            code: error.code,
          });
        }
        throw error;
      }

      // Execute bridge using Circle Wallets
      const bridgeResult = await executeCircleWalletsBridge({
        fromChain: result.data.fromChainId,
        toChain: result.data.toChainId,
        amount: result.data.amount,
        currency: result.data.currency,
        recipient: result.data.toAddress as `0x${string}`,
        isTestnet,
      });

      res.json({
        transferId: bridgeResult.transferId,
        burnTxHash: bridgeResult.burnTxHash,
        mintTxHash: bridgeResult.mintTxHash,
        attestation: bridgeResult.attestation,
        status: bridgeResult.status,
      });
    } catch (error) {
      console.error("Circle Wallets bridge error:", error);
      if (error instanceof AppError) {
        return res.status(400).json({
          error: error.userMessage,
          code: error.code,
        });
      }
      res.status(500).json({ error: "Failed to execute bridge" });
    }
  });

  // Retry bridge operation
  app.post("/api/bridge/retry", requirePlatform, rateLimit, async (req, res) => {
    try {
      const retrySchema = z.object({
        transferId: z.string().min(1),
        fromChainId: z.number().int().positive(),
        toChainId: z.number().int().positive(),
        currency: z.enum(["USDC", "EURC", "USYC"]),
        toAddress: z.string().refine((val) => /^0x[a-fA-F0-9]{40}$/.test(val), "Invalid to address"),
        isTestnet: z.boolean().optional(),
      });

      const result = retrySchema.safeParse({
        ...req.body,
        fromChainId: parseInt(req.body.fromChainId),
        toChainId: parseInt(req.body.toChainId),
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error.errors[0].message });
      }

      const isTestnet = result.data.isTestnet ?? true;
      const mode = getBridgeMode({
        sourceChain: result.data.fromChainId,
        isTestnet,
      });

      if (mode === 'circleWallets') {
        const bridgeResult = await retryCircleWalletsBridge(result.data.transferId, {
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          amount: '0', // Amount not needed for retry
          currency: result.data.currency,
          recipient: result.data.toAddress as `0x${string}`,
          isTestnet,
        });

        res.json({
          transferId: bridgeResult.transferId,
          burnTxHash: bridgeResult.burnTxHash,
          mintTxHash: bridgeResult.mintTxHash,
          attestation: bridgeResult.attestation,
          status: bridgeResult.status,
        });
      } else {
        return res.status(400).json({
          error: "Retry via API is only supported for Circle Wallets mode. Use client-side retry for EOA mode.",
        });
      }
    } catch (error) {
      console.error("Bridge retry error:", error);
      if (error instanceof AppError) {
        return res.status(400).json({
          error: error.userMessage,
          code: error.code,
        });
      }
      res.status(500).json({ error: "Failed to retry bridge" });
    }
  });

  // Legacy initiate endpoint (for backwards compatibility)
  app.post("/api/bridge/initiate", requirePlatform, rateLimit, async (req, res) => {
    try {
      const result = bridgeInitiateSchema.safeParse({
        ...req.body,
        fromChainId: parseInt(req.body.fromChainId),
        toChainId: parseInt(req.body.toChainId),
      });

      if (!result.success) {
        const firstError = result.error.errors[0];
        return res.status(400).json({ 
          error: firstError.message || `Missing required field: ${firstError.path.join('.')}` 
        });
      }

      const isTestnet = result.data.isTestnet ?? true;

      // Validate route
      try {
        validateRoute({
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          currency: result.data.currency,
          isTestnet,
        });
      } catch (error) {
        if (error instanceof AppError) {
          return res.status(400).json({
            error: error.userMessage,
            code: error.code,
            hasCircleWallets: hasCircleWalletsConfig(),
          });
        }
        throw error;
      }

      // For EOA mode, client should handle the bridge
      // For Circle Wallets mode, redirect to circle-wallets endpoint
      const mode = getBridgeMode({
        sourceChain: result.data.fromChainId,
        isTestnet,
      });

      if (mode === 'circleWallets') {
        // Execute server-side bridge
        const bridgeResult = await executeCircleWalletsBridge({
          fromChain: result.data.fromChainId,
          toChain: result.data.toChainId,
          amount: result.data.amount,
          currency: result.data.currency,
          recipient: result.data.toAddress as `0x${string}`,
          isTestnet,
        });

        return res.json({
          transferId: bridgeResult.transferId,
          burnTxHash: bridgeResult.burnTxHash,
          mintTxHash: bridgeResult.mintTxHash,
          attestation: bridgeResult.attestation,
          status: bridgeResult.status,
          mode: 'circleWallets',
        });
      }

      // EOA mode - return estimate (client handles execution)
      const estimate = await estimateBridge({
        amount: result.data.amount,
        currency: result.data.currency,
        fromChainId: result.data.fromChainId,
        toChainId: result.data.toChainId,
        fromAddress: result.data.fromAddress as `0x${string}`,
        toAddress: result.data.toAddress as `0x${string}`,
        isTestnet,
      });

      res.json({
        message: "Use client-side bridge for EOA mode",
        mode: 'eoa',
        estimatedTime: estimate.estimatedTime,
        steps: estimate.steps,
      });
    } catch (error) {
      console.error("Bridge initiate error:", error);
      if (error instanceof AppError) {
        return res.status(400).json({
          error: error.userMessage,
          code: error.code,
        });
      }
      res.status(500).json({ error: "Failed to initiate bridge" });
    }
  });

  // Get bridge history
  app.get("/api/bridge/history", requireAuth, rateLimit, async (req, res) => {
    try {
      // In a real implementation, this would fetch from database
      // For now, return empty array
      res.json([]);
    } catch (error) {
      console.error("Get bridge history error:", error);
      res.status(500).json({ error: "Failed to get bridge history" });
    }
  });
}

