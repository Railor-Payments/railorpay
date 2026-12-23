import {Products} from "./products";
import { Projects } from "./projects";
import { Webhooks } from "./webhooks";
export type {Product,ProductInput} from "./products";
export type { Project, ProjectInput } from "./projects";
export type { WebhookSubscription } from "./webhooks";
import { RailorPayClient, PingResponse } from "./client";
export { RailorPayError } from "./client";
import { Payments } from "./payments";

export interface KeyInfo {
  mode: "test" | "live";
  permissions: string[];
  key: { name: string | null; display: string };
  business: { id: string; name: string; verified: boolean };
  /** Set when the key works for one project only. */
  project: { id: string; name: string; domain: string | null } | null;
}

export class RailorPay {
  payments: Payments;
  products: Products;
  projects: Projects;
  webhooks: Webhooks;
  private client: RailorPayClient;

  constructor(apiKey: string, baseUrl?: string) {
    this.client = new RailorPayClient(apiKey, baseUrl);
    this.products = new Products(this.client);
    this.projects = new Projects(this.client);
    this.webhooks = new Webhooks(this.client);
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

  /** What this key is: its business, project, mode and permissions. */
  me(): Promise<KeyInfo> {
    return this.client.request<KeyInfo>("/api/me");
  }
}

// Export types
export type {
  CreatePaymentRequest,
  SimpleCreatePaymentRequest,
  CreatePaymentResponse,
  PaymentSummary,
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
