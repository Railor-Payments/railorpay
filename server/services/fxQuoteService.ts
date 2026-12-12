/**
 * FX Quote Service
 * Handles on-chain FX rate quotes (USDC ↔ EURC)
 * Quotes are locked for a period and expire
 */

import { db, requireDb } from "../db.js";
import { fxQuotes } from "../../shared/schema.js";
import { eq, and, gt, lt } from "drizzle-orm";

export interface CreateFxQuoteRequest {
  paymentId?: string;
  merchantId?: string;
  fromCurrency: "USDC" | "EURC" | "USYC";
  toCurrency: "USDC" | "EURC" | "USYC";
  amount: string;
  expiresInSeconds?: number; // Default: 30 seconds
}

export interface FxQuote {
  id: string;
  paymentId: string | null;
  merchantId: string | null;
  fromCurrency: string;
  toCurrency: string;
  rate: string;
  amount: string;
  convertedAmount: string;
  status: "active" | "expired" | "used";
  expiresAt: Date;
  createdAt: Date;
}

// Mock FX rates (in production, fetch from on-chain DEX or oracle)
const FX_RATES: Record<string, number> = {
  "USDC_EURC": 0.92, // 1 USDC = 0.92 EURC
  "EURC_USDC": 1.087, // 1 EURC = 1.087 USDC
  "USDC_USYC": 1.0, // 1 USDC = 1.0 USYC (approximate, USYC is yield-bearing)
  "USYC_USDC": 1.0, // 1 USYC = 1.0 USDC (approximate)
  "EURC_USYC": 1.087, // 1 EURC = 1.087 USYC (via USDC)
  "USYC_EURC": 0.92, // 1 USYC = 0.92 EURC (via USDC)
};

/**
 * Get current FX rate (mock implementation)
 * In production, this would fetch from on-chain DEX or oracle
 */
function getFxRate(fromCurrency: "USDC" | "EURC" | "USYC", toCurrency: "USDC" | "EURC" | "USYC"): number {
  if (fromCurrency === toCurrency) {
    return 1.0;
  }

  const key = `${fromCurrency}_${toCurrency}`;
  return FX_RATES[key] || 1.0;
}

/**
 * Create an FX quote
 * Locks the rate for the specified duration
 */
export async function createFxQuote(request: CreateFxQuoteRequest): Promise<FxQuote> {
  const dbInstance = requireDb();
  const expiresInSeconds = request.expiresInSeconds || 30; // Default 30 seconds
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

  const rate = getFxRate(request.fromCurrency, request.toCurrency);
  const amount = parseFloat(request.amount);
  const convertedAmount = amount * rate;

  const [quote] = await dbInstance
    .insert(fxQuotes)
    .values({
      paymentId: request.paymentId || null,
      merchantId: request.merchantId || null,
      fromCurrency: request.fromCurrency,
      toCurrency: request.toCurrency,
      rate: rate.toString(),
      amount: request.amount,
      convertedAmount: convertedAmount.toFixed(6),
      status: "active",
      expiresAt,
    })
    .returning();

  return quote as FxQuote;
}

/**
 * Get an active FX quote by ID
 */
export async function getFxQuote(quoteId: string): Promise<FxQuote | null> {
  const dbInstance = requireDb();
  const [quote] = await dbInstance
    .select()
    .from(fxQuotes)
    .where(eq(fxQuotes.id, quoteId));

  if (!quote) {
    return null;
  }

  // Check if quote has expired
  if (new Date(quote.expiresAt) < new Date() && quote.status === "active") {
    // Mark as expired
    await dbInstance
      .update(fxQuotes)
      .set({ status: "expired" })
      .where(eq(fxQuotes.id, quoteId));

    return { ...quote, status: "expired" } as FxQuote;
  }

  return quote as FxQuote;
}

/**
 * Mark FX quote as used
 */
export async function markFxQuoteAsUsed(quoteId: string): Promise<void> {
  const dbInstance = requireDb();
  await dbInstance
    .update(fxQuotes)
    .set({ status: "used" })
    .where(eq(fxQuotes.id, quoteId));
}

/**
 * Clean up expired quotes (background job)
 */
export async function cleanupExpiredQuotes(): Promise<void> {
  const dbInstance = requireDb();
  const now = new Date();
  await dbInstance
    .update(fxQuotes)
    .set({ status: "expired" })
    .where(
      and(
        eq(fxQuotes.status, "active"),
        lt(fxQuotes.expiresAt, now)
      )
    );
}

