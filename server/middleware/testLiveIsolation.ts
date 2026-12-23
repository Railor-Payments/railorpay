/**
 * Test/Live Mode Isolation Middleware
 * Ensures strict separation between test and live mode:
 * - Test API keys can only access test payments
 * - Live API keys can only access live payments
 * - Test payments cannot touch live settlement
 */

import type { Request, Response, NextFunction } from "express";
import { requireDb } from "../db.js";
import { payments } from "../../shared/schema.js";
import { eq } from "drizzle-orm";

declare module "express-serve-static-core" {
  interface Request {
    apiKeyMode?: "test" | "live";
  }
}

/**
 * Middleware to enforce test/live mode isolation
 * Must be used after requireApiKey middleware
 */
export async function enforceTestLiveIsolation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Skip if no merchant (public endpoints)
  if (!req.merchant) {
    return next();
  }

  if(!req.apiKeyMode) return next(); // Session routes use their own mode checks.
  try {
    const mode=req.apiKeyMode;
    // If accessing a payment, verify mode matches
    const paymentId = req.params.paymentId || req.params.id || req.body?.paymentId;
    if (paymentId && mode) {
      const dbInstance = requireDb();
      const [payment] = await dbInstance
        .select()
        .from(payments)
        .where(eq(payments.id, paymentId))
        .limit(1);

      // A project key must not learn about, or act on, another project's payments.
      if (payment && req.apiKeyProjectId && payment.projectId !== req.apiKeyProjectId) {
        return res.status(404).json({ error: "Payment not found" });
      }

      if (payment) {
        const paymentIsTest = payment.isTest;
        const keyIsTest = mode === "test";

        // Strict isolation: test keys can only access test payments, live keys can only access live payments
        if (paymentIsTest !== keyIsTest) {
          return res.status(403).json({
            error: "Mode mismatch",
            message: `Cannot access ${paymentIsTest ? "test" : "live"} payment with ${keyIsTest ? "test" : "live"} API key`,
          });
        }
      }
    }

    next();
  } catch (error) {
    console.error("Test/live isolation check error:", error);
    return res.status(503).json({error:"Payment mode verification unavailable."});
  }
}

/**
 * Helper to filter payments by mode
 */
export function filterPaymentsByMode<T extends { isTest: boolean }>(
  payments: T[],
  mode: "test" | "live"
): T[] {
  const isTest = mode === "test";
  return payments.filter((p) => p.isTest === isTest);
}

