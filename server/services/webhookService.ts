/**
 * Webhook Service
 * Handles webhook delivery with HMAC signatures, retries, and non-blocking dispatch
 */

import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { db, requireDb } from "../db.js";
import { payments, webhookSubscriptions, webhookEvents } from "../../shared/schema.js";
import { keepAlive } from "../lib/keepAlive.js";
import { BlockedAddress, publicRequest } from "../lib/publicHttp.js";
import { eq, and, inArray, desc, gt, isNull, lt, ne, or } from "drizzle-orm";

const MAX_TRIES = 3;
const RETRY_DELAYS = [1000, 5000]; // Waits after the first and second try
const RESEND_AFTER = [10, 60, 4 * 60, 12 * 60]; // Minutes before each later try, made by the scheduled job
const RESEND_FOR = 3 * 24 * 60; // Minutes after which an event is given up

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

/** One try. Records the answer, and whether this was the last try for now. */
async function attempt(eventId: string, subscription: Target, eventType: string, body: string, idempotencyKey: string, number: number, last: boolean) {
  let status: number | null = null;
  let answer = "";
  try {
    const response = await publicRequest(subscription.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "RailorPay-Webhooks/1.0",
        "x-arc-signature": generateWebhookSignature(body, subscription.secret),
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
  const delivered = status !== null && status >= 200 && status < 300;
  await requireDb()
    .update(webhookEvents)
    .set({
      status: delivered ? "delivered" : last ? "failed" : "pending",
      attempts: number,
      lastAttempt: new Date(),
      responseCode: status,
      // Postgres text cannot hold a zero byte.
      responseBody: answer.replace(/\0/g, ""),
    })
    .where(eq(webhookEvents.id, eventId));
  return { delivered, status, reason: delivered ? undefined : status === null ? answer : `Your server answered ${status}.` };
}

/** Deliver one event to one subscription. Resolves when it was accepted or every quick try is used up. */
async function deliver(subscription: Target, eventType: string, body: string, idempotencyKey: string, tries = MAX_TRIES) {
  const [event] = await requireDb()
    .insert(webhookEvents)
    .values({ endpointId: subscription.id, eventType, payload: body, status: "pending", attempts: 0 })
    .returning({ id: webhookEvents.id });
  for (let number = 1; ; number++) {
    const result = await attempt(event.id, subscription, eventType, body, idempotencyKey, number, number >= tries);
    if (result.delivered || number >= tries) return result;
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[number - 1]));
  }
}

/**
 * Try undelivered events again, for servers that were down for longer than the quick tries cover.
 * Also picks up events whose function stopped before it finished. Returns how many arrived.
 */
export async function resendWebhooks(limit = 40): Promise<number> {
  const now = Date.now(), ago = (minutes: number) => new Date(now - minutes * 60_000);
  const due = await requireDb().transaction(async tx => {
    const rows = await tx.select({ event: webhookEvents, subscription: webhookSubscriptions }).from(webhookEvents)
      .innerJoin(webhookSubscriptions, eq(webhookSubscriptions.id, webhookEvents.endpointId))
      .where(and(
        eq(webhookSubscriptions.active, true),
        // A test shows its answer right away, so it is never repeated.
        ne(webhookEvents.eventType, "webhook.test"),
        gt(webhookEvents.createdAt, ago(RESEND_FOR)),
        or(
          and(eq(webhookEvents.status, "pending"), lt(webhookEvents.createdAt, ago(5)), or(isNull(webhookEvents.lastAttempt), lt(webhookEvents.lastAttempt, ago(5)))),
          ...RESEND_AFTER.map((minutes, index) =>
            and(eq(webhookEvents.status, "failed"), eq(webhookEvents.attempts, MAX_TRIES + index), lt(webhookEvents.lastAttempt, ago(minutes)))),
        )))
      .orderBy(webhookEvents.createdAt).limit(limit)
      .for("update", { of: webhookEvents, skipLocked: true });
    // Moving the time forward keeps a second run from sending the same event.
    if (rows.length) await tx.update(webhookEvents).set({ lastAttempt: new Date(now) }).where(inArray(webhookEvents.id, rows.map(row => row.event.id)));
    return rows;
  });
  const results = await Promise.all(due.map(({ event, subscription }) => {
    const key = String((JSON.parse(event.payload) as { idempotencyKey?: string }).idempotencyKey ?? event.id);
    return attempt(event.id, subscription, event.eventType, event.payload, key, Math.max(event.attempts + 1, MAX_TRIES + 1), true)
      .catch(error => { console.error(`Webhook ${event.id} could not be resent:`, error instanceof Error ? error.message : error); return { delivered: false }; });
  }));
  return results.filter(result => result.delivered).length;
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

