import type { Express, NextFunction, Request, Response } from "express";
import { randomBytes } from "crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { verifyMessage } from "viem";
import { z } from "zod";
import { requireDb } from "../db.js";
import { publicOrigin } from "../lib/publicOrigin.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { getExplorerLink } from "../services/arcService.js";
import { invoices, payments, subscriptions } from "../../shared/schema.js";

declare module "express-session" {
  interface SessionData {
    customerLogin?: { address: string; message: string; expiresAt: number };
    customerWallet?: { address: string; expiresAt: number };
  }
}

const wallet = z.string().regex(/^0x[0-9a-f]{40}$/i).transform(value => value.toLowerCase());
const HOUR = 3_600_000;

function customer(req: Request): string | null {
  const proven = req.session.customerWallet;
  return proven && proven.expiresAt > Date.now() ? proven.address : null;
}

/** Payment history is private. Knowing an address is not enough: its owner has to sign first. */
function requireCustomer(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  if (!customer(req)) return res.status(401).json({ error: "Sign in with your wallet to see your payments." });
  next();
}

const guard = (label: string, handler: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try { await handler(req, res); }
  catch (error) {
    console.error(label, error instanceof Error ? error.message : error);
    if (!res.headersSent) res.status(500).json({ error: "Something went wrong. Try again." });
  }
};

export function registerCustomerRoutes(app: Express) {
  app.get("/api/customer/session", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ address: customer(req) });
  });

  app.post("/api/customer/challenge", rateLimit, (req, res) => {
    const address = wallet.safeParse(req.body?.address);
    if (!address.success) return res.status(400).json({ error: "Invalid wallet address" });
    const message = ["See your Railor Pay payments and subscriptions.", publicOrigin(), "Wallet: " + address.data,
      "Nonce: " + randomBytes(32).toString("hex"), "This does not move any money."].join("\n");
    req.session.customerLogin = { address: address.data, message, expiresAt: Date.now() + 300_000 };
    res.setHeader("Cache-Control", "no-store");
    res.json({ message });
  });

  app.post("/api/customer/session", rateLimit, guard("Customer sign-in failed:", async (req, res) => {
    const challenge = req.session.customerLogin;
    const signature = z.string().regex(/^0x[0-9a-f]{130}$/i).safeParse(req.body?.signature);
    delete req.session.customerLogin;
    if (!challenge || challenge.expiresAt <= Date.now() || !signature.success) return res.status(401).json({ error: "Request a new message and sign it with your wallet." });
    const valid = await verifyMessage({
      address: challenge.address as `0x${string}`, message: challenge.message, signature: signature.data as `0x${string}`,
    }).catch(() => false);
    if (!valid) return res.status(401).json({ error: "Invalid wallet signature" });
    req.session.customerWallet = { address: challenge.address, expiresAt: Date.now() + HOUR };
    res.json({ address: challenge.address });
  }));

  app.get("/api/customer/subscriptions", requireCustomer, guard("Get customer subscriptions error:", async (req, res) => {
    res.json(await requireDb().select({
      id: subscriptions.id, amount: subscriptions.amount, currency: subscriptions.currency, interval: subscriptions.interval,
      status: subscriptions.status, nextBillingAt: subscriptions.nextBillingAt, canceledAt: subscriptions.canceledAt,
    }).from(subscriptions).where(and(
      eq(sql`lower(${subscriptions.customerWallet})`, customer(req)!), inArray(subscriptions.status, ["active", "paused"]))));
  }));

  app.get("/api/customer/invoices", requireCustomer, guard("Get customer invoices error:", async (req, res) => {
    res.json(await requireDb().select({
      id: invoices.id, invoiceNumber: invoices.invoiceNumber, amount: invoices.amount, currency: invoices.currency,
      status: invoices.status, createdAt: invoices.createdAt, paymentId: invoices.paymentId,
    }).from(invoices).innerJoin(payments, eq(payments.id, invoices.paymentId))
      .where(eq(sql`lower(${payments.payerWallet})`, customer(req)!)).orderBy(desc(invoices.createdAt)).limit(100));
  }));

  app.get("/api/customer/payments", requireCustomer, guard("Get customer payments error:", async (req, res) => {
    const rows = await requireDb().select({
      id: payments.id, amount: payments.amount, currency: payments.currency, status: payments.status, txHash: payments.txHash,
      createdAt: payments.createdAt, description: payments.description, isTest: payments.isTest, chainId: payments.paymentChainId,
    }).from(payments).where(eq(sql`lower(${payments.payerWallet})`, customer(req)!)).orderBy(desc(payments.createdAt)).limit(100);
    res.json(rows.map(({ chainId, ...row }) => ({ ...row, explorerLink: row.txHash ? getExplorerLink(row.txHash, row.isTest, chainId) : null })));
  }));

  app.post("/api/customer/subscriptions/:id/cancel", requireCustomer, guard("Cancel subscription error:", async (req, res) => {
    const [canceled] = await requireDb().update(subscriptions)
      .set({ status: "canceled", canceledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(subscriptions.id, req.params.id), eq(sql`lower(${subscriptions.customerWallet})`, customer(req)!), eq(subscriptions.status, "active")))
      .returning({ id: subscriptions.id });
    if (!canceled) return res.status(404).json({ error: "No active subscription found." });
    res.json({ success: true });
  }));
}
