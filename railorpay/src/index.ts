import {Products} from "./products";
export type {Product,ProductInput} from "./products";
import { RailorPayClient, PingResponse } from "./client";
import { Payments } from "./payments";

export class RailorPay {
  payments: Payments;
  products: Products;
  private client: RailorPayClient;

  constructor(apiKey: string, baseUrl?: string) {
    this.client = new RailorPayClient(apiKey, baseUrl);
    this.products = new Products(this.client);
    this.payments = new Payments(this.client);
  }

  /**
   * Ping the RailorPay API to verify connectivity
   * 
   * @example
   * ```typescript
   * const result = await railorpay.ping();
   * console.log(result.status); // "ok"
   * ```
   */
  ping(): Promise<PingResponse> {
    return this.client.ping();
  }
}

// Export types
export type {
  CreatePaymentRequest,
  SimpleCreatePaymentRequest,
  CreatePaymentResponse,
  Payment,
  ConfirmPaymentRequest,
  ConfirmPaymentResponse,
  FailPaymentRequest,
  FailPaymentResponse,
  ExpirePaymentRequest,
  ExpirePaymentResponse,
} from "./payments";

export type { PingResponse } from "./client";

// Default export

export default RailorPay;

/** Create a hosted checkout from a server process and return its URL. */
export async function checkout(amount: string, currency: "USDC" | "EURC" = "USDC"): Promise<string> {
  const env = (globalThis as {process?: {env?: Record<string, string>}}).process?.env;
  const key = env?.RAILOR_PAY_SECRET_KEY || env?.RAILOR_PAY_KEY;
  if (!key?.trim()) throw new Error("Set RAILOR_PAY_SECRET_KEY on your server.");
  const pay = new RailorPay(key.trim(), env?.RAILOR_PAY_BASE_URL?.replace(/\/+$/, "") || undefined);
  const payment = await pay.payments.create({ amount, currency });
  if (!payment.checkout_url) throw new Error("Railor Pay returned no checkout URL.");
  return payment.checkout_url;
}
