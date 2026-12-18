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
      if (!db) {
        return res.status(500).json({ error: "Database not configured" });
      }

      const [invoice] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.paymentId, paymentId))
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

      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice ${esc(invoice.invoiceNumber)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background: #f5f5f5;
      padding: 20px;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      border-radius: 8px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px solid #eee;
    }
    .merchant-info h1 {
      font-size: 24px;
      margin-bottom: 10px;
      color: #1a1a1a;
    }
    .invoice-number {
      text-align: right;
    }
    .invoice-number h2 {
      font-size: 18px;
      color: #666;
      margin-bottom: 5px;
    }
    .invoice-number .number {
      font-size: 24px;
      font-weight: bold;
      color: #1a1a1a;
    }
    .details {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-bottom: 40px;
    }
    .detail-section h3 {
      font-size: 14px;
      text-transform: uppercase;
      color: #666;
      margin-bottom: 10px;
      letter-spacing: 0.5px;
    }
    .detail-section p {
      margin: 5px 0;
      color: #1a1a1a;
    }
    .items {
      margin: 40px 0;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
    }
    .items-table th {
      text-align: left;
      padding: 12px;
      background: #f9f9f9;
      border-bottom: 2px solid #eee;
      font-weight: 600;
      color: #666;
      font-size: 14px;
      text-transform: uppercase;
    }
    .items-table td {
      padding: 15px 12px;
      border-bottom: 1px solid #eee;
    }
    .items-table tr:last-child td {
      border-bottom: none;
    }
    .text-right {
      text-align: right;
    }
    .total-section {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 2px solid #eee;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      font-size: 16px;
    }
    .total-row.total {
      font-size: 20px;
      font-weight: bold;
      color: #1a1a1a;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 2px solid #eee;
    }
    .status {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      margin-top: 10px;
    }
    .status.paid { background: #d4edda; color: #155724; }
    .status.sent { background: #d1ecf1; color: #0c5460; }
    .status.failed { background: #f8d7da; color: #721c24; }
    .status.overdue { background: #f8d7da; color: #721c24; }
    .pay { margin-top: 28px; text-align: center; }
    .pay button { width: 100%; max-width: 360px; border: 0; border-radius: 10px; background: #5a0124; color: #fff; font-family: inherit; font-weight: 600; font-size: 16px; padding: 16px; cursor: pointer; }
    .pay button:hover { background: #730530; }
    .pay p { margin-top: 10px; color: #666; font-size: 13px; }
    @media print { .pay { display: none; } }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 2px solid #eee;
      text-align: center;
      color: #666;
      font-size: 12px;
    }
    .tx-hash {
      font-family: monospace;
      font-size: 12px;
      color: #666;
      word-break: break-all;
    }
    .tx-hash a {
      color: #0066cc;
      text-decoration: none;
    }
    .tx-hash a:hover {
      text-decoration: underline;
    }
    @media print {
      body { background: white; padding: 0; }
      .invoice-container { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <div class="header">
      <div class="merchant-info">
        <h1>${esc(merchantProfile?.businessName || merchant?.name || "Merchant")}</h1>
        ${merchantProfile?.addressLine1 ? `<p>${esc(merchantProfile.addressLine1)}</p>` : ""}
        ${merchantProfile?.city && merchantProfile?.state ? `<p>${esc(merchantProfile.city)}, ${esc(merchantProfile.state)} ${esc(merchantProfile.postalCode)}</p>` : ""}
      </div>
      <div class="invoice-number">
        <h2>Invoice</h2>
        <div class="number">${esc(invoice.invoiceNumber)}</div>
        <div class="status ${esc(invoice.status)}">${esc(invoice.status)}</div>
      </div>
    </div>

    <div class="details">
      <div class="detail-section">
        <h3>Bill To</h3>
        ${invoice.customerName ? `<p><strong>${esc(invoice.customerName)}</strong></p>` : ""}
        <p>${esc(invoice.customerEmail)}</p>
      </div>
      <div class="detail-section">
        <h3>Invoice Details</h3>
        <p><strong>Date:</strong> ${new Date(invoice.createdAt).toLocaleDateString()}</p>
        ${invoice.dueDate ? `<p><strong>Due Date:</strong> ${new Date(invoice.dueDate).toLocaleDateString()}</p>` : ""}
        ${payment?.txHash ? `<p class="tx-hash"><strong>Transaction:</strong> <a href="${esc(getExplorerLink(payment.txHash, payment.isTest, payment.paymentChainId))}" target="_blank" rel="noopener">${esc(payment.txHash)}</a></p>` : ""}
      </div>
    </div>

    <div class="items">
      <table class="items-table">
        <thead>
          <tr>
            <th>Description</th>
            <th class="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${esc(invoice.description || "Payment")}</td>
            <td class="text-right">${grossAmount.toFixed(2)} ${esc(invoice.currency)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="total-section">
      <div class="total-row total">
        <span>Total due:</span>
        <span>${grossAmount.toFixed(2)} ${esc(invoice.currency)}</span>
      </div>
    </div>

    ${invoice.status !== "paid" && invoice.status !== "cancelled" ? `
    <form class="pay" method="post" action="/invoice/${esc(invoice.id)}/pay">
      <button type="submit">Pay ${grossAmount.toFixed(2)} ${esc(invoice.currency)}</button>
      <p>Opens Railor Pay checkout. ${payment?.isTest === false ? "" : "Test invoice · Arc Testnet, no real money moves."}</p>
    </form>` : ""}

    <div class="footer">
      <p>This invoice was generated by Railor Pay</p>
      ${payment?.txHash ? `<p>Transaction verified on-chain</p>` : ""}
    </div>
  </div>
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
