/**
 * Invoice Routes
 * Handles invoice viewing, PDF generation, and public invoice URLs
 */

import { Express } from "express";
import { db, requireDb } from "../db.js";
import { invoices, payments, merchants, merchantProfiles } from "../../shared/schema.js";
import { eq, and } from "drizzle-orm";
import { storage } from "../storage.js";
import { getExplorerLink } from "../services/arcService.js";

export const INVOICE_CHECKOUT_MINUTES = 30 * 24 * 60;
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]!);
const openCheckout = (status?: string, expiresAt?: Date | null) =>
  (status === "created" || status === "pending") && (!expiresAt || new Date(expiresAt) > new Date());

export function registerInvoiceRoutes(app: Express) {
  // Helper: Get invoice by payment ID
  app.get("/api/invoices/by-payment/:paymentId", async (req, res) => {
    try {
      const { paymentId } = req.params;
      if (!req.session.merchantId) return res.status(401).json({ error: "Unauthorized" });
      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const [invoice] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.paymentId, paymentId), eq(invoices.merchantId, req.session.merchantId)))
        .limit(1);

      if (!invoice) {
        return res.status(404).json({ error: "Invoice not found" });
      }

      res.json(invoice);
    } catch (error) {
      console.error("Get invoice by payment ID error:", error);
      res.status(500).json({ error: "Failed to get invoice" });
    }
  });

  // Public invoice detail page (HTML) - accepts invoice ID or payment ID
  app.get("/invoice/:id", async (req, res) => {
    try {
      const { id } = req.params;
      if (!db) {
        return res.status(500).send("Database not configured");
      }

      // Try to find invoice by ID first
      let [invoice] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, id))
        .limit(1);

      // If not found, try to find by payment ID
      if (!invoice) {
        [invoice] = await db
          .select()
          .from(invoices)
          .where(eq(invoices.paymentId, id))
          .limit(1);
      }

      if (!invoice) {
        return res.status(404).send("Invoice not found");
      }

      // Get merchant info
      const merchant = await storage.getMerchant(invoice.merchantId);
      const merchantProfile = merchant?.walletAddress
        ? await storage.getMerchantProfile(merchant.walletAddress)
        : null;

      // Get payment info if linked
      let payment = null;
      if (invoice.paymentId) {
        payment = await storage.getPayment(invoice.paymentId);
      }

      const grossAmount = parseFloat(invoice.amount);
      const total = `${grossAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <small>${esc(invoice.currency)}</small>`;
      const merchantName = merchantProfile?.businessName || merchant?.name || "Merchant";
      const day = (value: Date | string) => new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
      const open = invoice.status !== "paid" && invoice.status !== "cancelled";

      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice ${esc(invoice.invoiceNumber)}</title>
  <link rel="icon" href="/favicon.ico">
  <style>
    @font-face { font-family: "Railor Sans"; src: url("/brand/type/mona-sans.woff2") format("woff2"); font-weight: 200 900; font-stretch: 75% 125%; font-display: swap; }
    @font-face { font-family: "Railor Mono"; src: url("/brand/type/geist-mono.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { min-height: 100vh; font: 400 16px/1.5 "Railor Sans", "Helvetica Neue", Arial, sans-serif; font-variant-numeric: lining-nums; color: #0a0d14; background: #03215b url("/brand/scene/${invoice.status === "paid" ? "signal" : "signal-off"}.webp") 50% 100% / cover fixed no-repeat; -webkit-font-smoothing: antialiased; }
    .sheet { width: min(760px, calc(100% - 32px)); margin: clamp(16px, 6vh, 72px) auto; background: #fff; }
    .head, .who, .lines, .sum, .pay, .foot { padding-inline: clamp(22px, 6vw, 56px); }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-top: clamp(26px, 6vw, 52px); }
    h1 { font-size: clamp(1.7rem, 4vw, 2.4rem); font-weight: 430; font-stretch: 88%; letter-spacing: -.035em; line-height: 1.08; overflow-wrap: anywhere; }
    .head p { margin-top: 6px; color: #4e5968; }
    .status { display: inline-flex; align-items: center; gap: 8px; padding-top: 10px; font-size: .9375rem; font-weight: 500; text-transform: capitalize; white-space: nowrap; color: #4e5968; }
    .status::before { content: ""; width: 9px; height: 9px; background: #8a96a5; }
    .status.paid { color: #0a7547; } .status.paid::before { background: #12a869; }
    .status.sent { color: #8f4c0c; } .status.sent::before { background: #e58a35; }
    .status.failed, .status.overdue { color: #b3261e; } .status.failed::before, .status.overdue::before { background: #d9463c; }
    .who { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 22px 28px; margin-top: 44px; padding-block: 24px; border-block: 1px solid #dfe5eb; }
    .who span, .tx span { display: block; color: #5c6878; font-size: .9375rem; }
    .who b { display: block; font-weight: 500; overflow-wrap: anywhere; }
    .lines { margin-top: 28px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-weight: 400; font-size: .9375rem; color: #5c6878; padding: 0 0 10px; border-bottom: 1px solid #0a0d14; }
    td { padding: 18px 0; border-bottom: 1px solid #dfe5eb; vertical-align: top; overflow-wrap: anywhere; }
    th + th, td + td { text-align: right; padding-left: 20px; white-space: nowrap; }
    td small { font-size: .875rem; color: #4e5968; }
    .sum { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 20px; padding-block: 26px 34px; }
    .sum strong { font-size: clamp(2.6rem, 8vw, 4.25rem); font-weight: 400; font-stretch: 82%; letter-spacing: -.045em; line-height: 1; }
    .sum small { font-size: 1.125rem; font-stretch: 100%; letter-spacing: 0; }
    .tx { padding: 0 clamp(22px, 6vw, 56px) 28px; }
    .tx a { font: 400 .875rem/1.5 "Railor Mono", monospace; color: #0b4c95; word-break: break-all; }
    .pay { padding-bottom: 34px; }
    .pay button { width: 100%; min-height: 60px; border: 0; border-radius: 2px; background: #0a0d14; color: #fff; font: inherit; font-size: 1.0625rem; font-weight: 500; cursor: pointer; transition: background-color .25s; }
    .pay button:hover { background: #083a78; }
    .pay button small { font-size: 1em; }
    .pay p { margin-top: 12px; font-size: .9375rem; color: #4e5968; }
    :focus-visible { outline: 2px solid #2f74bd; outline-offset: 3px; }
    .foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 20px; padding-block: 18px; border-top: 1px solid #dfe5eb; font-size: .9375rem; color: #5c6878; }
    @media print { body { background: #fff; } .sheet { width: 100%; margin: 0; } .pay { display: none; } }
  </style>
</head>
<body>
  <main class="sheet">
    <div class="head">
      <div>
        <h1>${esc(merchantName)}</h1>
        ${merchantProfile?.addressLine1 ? `<p>${esc(merchantProfile.addressLine1)}</p>` : ""}
        ${merchantProfile?.city && merchantProfile?.state ? `<p>${esc(merchantProfile.city)}, ${esc(merchantProfile.state)} ${esc(merchantProfile.postalCode)}</p>` : ""}
      </div>
      <span class="status ${esc(invoice.status)}">${esc(invoice.status)}</span>
    </div>

    <div class="who">
      <div><span>Invoice</span><b>${esc(invoice.invoiceNumber)}</b></div>
      <div><span>Bill to</span>${invoice.customerName ? `<b>${esc(invoice.customerName)}</b>` : ""}<b>${esc(invoice.customerEmail)}</b></div>
      <div><span>Date</span><b>${day(invoice.createdAt)}</b></div>
      ${invoice.dueDate ? `<div><span>Due date</span><b>${day(invoice.dueDate)}</b></div>` : ""}
    </div>

    <div class="lines"><table>
      <thead><tr><th>Description</th><th>Amount</th></tr></thead>
      <tbody><tr><td>${esc(invoice.description || "Payment")}</td><td>${total}</td></tr></tbody>
    </table></div>

    <div class="sum"><span>${invoice.status === "paid" ? "Paid" : "Total due"}</span><strong>${total}</strong></div>

    ${payment?.txHash ? `<p class="tx"><span>Transaction</span><a href="${esc(getExplorerLink(payment.txHash, payment.isTest, payment.paymentChainId))}" target="_blank" rel="noopener">${esc(payment.txHash)}</a></p>` : ""}

    ${open ? `
    <form class="pay" method="post" action="/invoice/${esc(invoice.id)}/pay">
      <button type="submit">Pay ${total}</button>
      <p>Opens Railor Pay checkout. ${payment?.isTest === false ? "" : "Test invoice · Arc Testnet, no real money moves."}</p>
    </form>` : ""}

    <div class="foot">
      <span>This invoice was generated by Railor Pay</span>
      ${payment?.txHash ? `<span>Transaction verified on-chain</span>` : ""}
    </div>
  </main>
</body>
</html>
      `;

      res.setHeader("Content-Type", "text/html");
      res.send(html);
    } catch (error) {
      console.error("Invoice detail error:", error);
      res.status(500).send("Error loading invoice");
    }
  });

  // Buyer pays an invoice: reuse its open checkout, or open a fresh one in the same mode.
  app.post("/invoice/:id/pay", async (req, res) => {
    try {
      const [invoice] = await requireDb().select().from(invoices).where(eq(invoices.id, req.params.id)).limit(1);
      if (!invoice) return res.status(404).send("Invoice not found");
      if (invoice.status === "paid" || invoice.status === "cancelled") return res.redirect(303, `/invoice/${invoice.id}`);
      const previous = invoice.paymentId ? await storage.getPayment(invoice.paymentId) : undefined;
      if (previous && openCheckout(previous.status, previous.expiresAt)) return res.redirect(303, `/pay/${previous.id}`);
      if (!previous) {
        return res.status(409).type("text/plain").send("This invoice has no checkout. Ask the merchant to send a new invoice.");
      }
      const { createPayment } = await import("../services/paymentService.js");
      const payment = await createPayment({
        merchantId: invoice.merchantId,
        amount: invoice.amount,
        currency: previous.currency,
        settlementCurrency: previous.settlementCurrency,
        paymentChainId: previous.paymentChainId ?? undefined,
        description: previous.description ?? undefined,
        customerEmail: invoice.customerEmail,
        merchantWallet: previous.merchantWallet ?? "",
        expiresInMinutes: INVOICE_CHECKOUT_MINUTES,
        isTest: previous.isTest,
      });
      await storage.updateInvoice(invoice.id, { paymentId: payment.id });
      res.redirect(303, `/pay/${payment.id}`);
    } catch (error) {
      console.error("Invoice pay error:", error);
      res.status(500).type("text/plain").send("Could not open checkout. Please try again.");
    }
  });

  // Download invoice as PDF (returns HTML for now, can be enhanced with PDF library)
  app.get("/invoice/:invoiceId/download", async (req, res) => {
    try {
      const { invoiceId } = req.params;
      if (!db) {
        return res.status(500).send("Database not configured");
      }

      const [invoice] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceId))
        .limit(1);

      if (!invoice) {
        return res.status(404).send("Invoice not found");
      }

      // Redirect to HTML view for now (can be enhanced with PDF generation library like puppeteer)
      res.redirect(`/invoice/${invoiceId}`);
    } catch (error) {
      console.error("Invoice download error:", error);
      res.status(500).send("Error downloading invoice");
    }
  });
}
