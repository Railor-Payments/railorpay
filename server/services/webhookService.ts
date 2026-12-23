/**
 * Webhook Service
 * Handles webhook delivery with HMAC signatures, retries, and non-blocking dispatch
 */

import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { db, requireDb } from "../db.js";
import { payments, webhookSubscriptions, webhookEvents } from "../../shared/schema.js";
import { keepAlive } from "../lib/keepAlive.js";
import { BlockedAddress, publicRequest } from "../lib/publicHttp.js";
import { eq, and, inArray, desc } from "drizzle-orm";

const MAX_TRIES = 3;
const RETRY_DELAYS = [1000, 5000]; // Waits after the first and second try

/**
 * Generate HMAC signature for webhook payload
 */
export function generateWebhookSignature(payload: string, secret: string): string {
  const hmac = createHmac("sha256", secret);
  hmac.update(payload);
  return hmac.digest("hex");
}

/**
 * Verify webhook signature
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  try {
    const expectedSignature = generateWebhookSignature(payload, secret);
    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(signature, "hex");

    if (expectedBuffer.length !== receivedBuffer.length) {
      return false;
    }

    return timingSafeEqual(expectedBuffer, receivedBuffer);
  } catch (error) {
    console.error("Error verifying webhook signature:", error);
    return false;
  }
}

/** Which payment an event is about, whatever shape its data has. */
function paymentIdOf(eventType: string, data: Record<string, any>): string | undefined {
  return data.paymentId ?? data.payment?.id ?? (eventType.startsWith("payment.") ? data.id : undefined);
}

type Target = { id: string; url: string; secret: string };

/** Deliver one event to one subscription. Resolves when it was accepted or every try is used up. */
async function deliver(subscription: Target, eventType: string, body: string, idempotencyKey: string, tries = MAX_TRIES) {
  const [event] = await requireDb()
    .insert(webhookEvents)
    .values({ endpointId: subscription.id, eventType, payload: body, status: "pending", attempts: 0 })
    .returning({ id: webhookEvents.id });
  const signature = generateWebhookSignature(body, subscription.secret);

  for (let attempt = 1; ; attempt++) {
    let status: number | null = null;
    let answer = "";
    try {
      const response = await publicRequest(subscription.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "RailorPay-Webhooks/1.0",
          "x-arc-signature": signature,
          "x-arc-event-type": eventType,
          "x-arc-idempotency-key": idempotencyKey,
        },
        body,
        timeout: 10000,
        maxBytes: 1000,
      });
      status = response.status;
      answer = response.body;
    } catch (error) {
      answer = error instanceof BlockedAddress ? error.message : "No answer from this address.";
    }
    const accepted = status !== null && status >= 200 && status < 300;
    const last = accepted || attempt >= tries;
    await requireDb()
      .update(webhookEvents)
      .set({
        status: accepted ? "delivered" : last ? "failed" : "pending",
        attempts: attempt,
        lastAttempt: new Date(),
        responseCode: status,
        // Postgres text cannot hold a zero byte.
        responseBody: answer.replace(/\0/g, ""),
      })
      .where(eq(webhookEvents.id, event.id));
    if (last) return { delivered: accepted, status, reason: accepted ? undefined : status === null ? answer : `Your server answered ${status}.` };
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[attempt - 1]));
  }
}

/** One try at one endpoint, so the merchant sees the real answer right away. */
export function sendTestWebhook(subscription: Target & { projectId?: string | null }) {
  const idempotencyKey = randomBytes(16).toString("hex");
  const timestamp = new Date().toISOString();
  const body = JSON.stringify({ type: "webhook.test", data: { message: "This is a test webhook from Railor Pay", timestamp, projectId: subscription.projectId ?? null, isTest: true }, idempotencyKey, timestamp });
  return deliver(subscription, "webhook.test", body, idempotencyKey, 1);
}

/**
 * Send an event to every active subscription that asked for it.
 * Returns once the event is matched. Delivery and retries carry on after the response,
 * and keepAlive stops Vercel from freezing the function before they finish.
 */
export async function dispatchWebhook(
  merchantId: string,
  eventType: string,
  payload: Record<string, any>
): Promise<void> {
  if (!db) {
    console.warn("Database not configured, skipping webhook dispatch");
    return;
  }
  const work = send(merchantId, eventType, payload).catch(error => {
    // Webhooks never block or fail the payment itself.
    console.error("Webhook dispatch failed:", error instanceof Error ? error.message : error);
    return [];
  });
  keepAlive(work.then(deliveries => Promise.all(deliveries)));
  await work;
}

async function send(merchantId: string, eventType: string, payload: Record<string, any>): Promise<Promise<unknown>[]> {
  const subscriptions = (await requireDb()
    .select()
    .from(webhookSubscriptions)
    .where(and(eq(webhookSubscriptions.merchantId, merchantId), eq(webhookSubscriptions.active, true))))
    .filter(subscription => subscription.events.includes(eventType));
  if (!subscriptions.length) return [];

  const data = { ...(payload.data ?? {}) };
  const paymentId = paymentIdOf(eventType, data);
  if (paymentId) {
    const [payment] = await requireDb()
      .select({ projectId: payments.projectId, isTest: payments.isTest })
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.merchantId, merchantId)));
    // Every payment event says which project it is for and whether real money moved.
    if (payment) Object.assign(data, { projectId: payment.projectId, isTest: payment.isTest });
  }
  const idempotencyKey: string = payload.idempotencyKey ?? randomBytes(16).toString("hex");
  const body = JSON.stringify({ type: eventType, ...payload, data, idempotencyKey, timestamp: payload.timestamp ?? new Date().toISOString() });

  return subscriptions
    .filter(subscription => !subscription.projectId || subscription.projectId === data.projectId)
    .map(subscription => deliver(subscription, eventType, body, idempotencyKey).catch(error => {
      console.error(`Webhook ${subscription.id} could not be delivered:`, error instanceof Error ? error.message : error);
    }));
}

/**
 * Get webhook events for a merchant
 */
export async function getWebhookEvents(merchantId: string, limit: number = 100, projectId?: string) {
  if (!db) throw new Error("Database not configured");
  const subscriptions = await db
    .select()
    .from(webhookSubscriptions)
    .where(and(eq(webhookSubscriptions.merchantId, merchantId), projectId ? eq(webhookSubscriptions.projectId, projectId) : undefined));

  const subscriptionIds = subscriptions.map((s) => s.id);

  if (subscriptionIds.length === 0) {
    return [];
  }

  const events = await db
    .select()
    .from(webhookEvents)
    .where(inArray(webhookEvents.endpointId, subscriptionIds))
    .orderBy(desc(webhookEvents.createdAt))
    .limit(limit);

  return events;
}

