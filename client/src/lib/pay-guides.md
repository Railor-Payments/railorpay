# Railor Pay developer guide

Base URL: https://pay.railor.xyz

Railor Pay (formerly ArcPay Systems) creates hosted stablecoin checkouts. The merchant server creates an order. The buyer approves a transfer in a wallet. The merchant server verifies the payment before delivering the order.

## Getting started

### Your first checkout {#introduction}

Create a 100 USDC checkout for a Pro upgrade on Arc Testnet. You’ll need a merchant account, a test wallet and a server running Node.js or Python.

#### Prepare your workspace

1. Open [Receiving wallets](https://pay.railor.xyz/dashboard/settings#wallets) and verify your receiving address. Use an EVM wallet on Arc Testnet.
2. Open [API access](https://pay.railor.xyz/developers/api-keys), switch to **Test**, choose **Create key** and then **Run my app**.
3. Save the key as `RAILOR_PAY_SECRET_KEY` in your server environment. Restart your application after updating its environment.

Keep the key on your server. Never paste it into browser code or share it in a support request.

#### Install the SDK and create a checkout

Install the package for your runtime from your project folder. Prefer an AI assistant? Copy the [one-prompt setup](#ai-setup) instead.

**Node.js**

```bash
npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
```

Save this as `checkout.mjs` and run `node checkout.mjs` on the server.

```javascript
import { checkout } from "railorpay";
const url = await checkout("100.00");
console.log(url);
```

**Python**

```bash
python -m pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl
```

Save this as `checkout.py` and run `python checkout.py` on the server.

```python
import railorpay
url = railorpay.checkout("100.00")
print(url)
```

#### Verify the test checkout

Open the printed URL. Check that it shows 100 USDC, Arc Testnet and your receiving address. Stop if the wallet prompts you to use a live network.

To test the full flow, approve the transfer with a funded test wallet. Open [Transactions](https://pay.railor.xyz/dashboard/transactions) in test mode and check for a confirmed payment. If the checkout stays pending, [retrieve the payment](#get-payment) before retrying.

#### Connect a real order

The helper returns only a URL. For a production order, [create a payment](#create-payment) with an idempotency key, store its ID next to your order and send only the checkout URL to your frontend. Opening the URL does not confirm payment.

### Set up with one prompt {#ai-setup}

Let an AI coding assistant add Railor Pay to your project. Copy the prompt below, or choose **Copy setup prompt** on [API access](https://pay.railor.xyz/developers/api-keys), and paste it into Claude Code, Cursor, Codex or ChatGPT from inside your project.

#### The prompt

```text
Add Railor Pay stablecoin checkout (USDC/EURC) to this project.

Reference: https://pay.railor.xyz/llms-full.txt (read it before writing code).

1. Install the SDK for this project's server language:
   - Node.js: npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
   - Python: pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl
2. Read the key from the RAILOR_PAY_SECRET_KEY environment variable on the server only.
   Add RAILOR_PAY_SECRET_KEY= to .env.example, make sure .env is git-ignored, and ask me to paste my pay_ key into .env myself.
   Never hardcode, log, commit or send the key to the browser.
3. Add a server route that creates a checkout for an order:
   - Node.js: import RailorPay from "railorpay"; const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);
     const payment = await pay.payments.create({ amount: "25.00", currency: "USDC", description: "Order #123", customerEmail });
   - Python: pay = railorpay.RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"]); payment = pay.payments.create(amount="25.00", currency="USDC", description="Order #123")
   Calculate the amount on the server. Save payment.id with the order, then redirect the buyer to payment.checkout_url.
   If this project sells fixed plans, create each plan once with pay.products.create({ name, price }), keep the product id in config,
   and start each sale with pay.products.checkout(productId, { idempotencyKey: orderId }).
4. Add a webhook route for Railor Pay events. Verify the x-arc-signature header (hex HMAC-SHA256 of the raw request body, using the webhook secret from RAILOR_PAY_WEBHOOK_SECRET) before parsing JSON.
   Then call pay.payments.retrieve(id) and mark the order paid only when status is "confirmed". Make the handler safe to run twice.
5. Keep test mode: a test key uses Arc Testnet, so no real money moves.
   When done, tell me how to run one test checkout end to end and where to add the webhook URL (https://pay.railor.xyz/developers/webhooks).

Change only what this integration needs.
```

#### What happens next

1. The assistant installs the SDK and adds a checkout route and a webhook route.
2. It asks you to paste your `pay_` key into `.env`. Create a test key on [API access](https://pay.railor.xyz/developers/api-keys) and choose **Copy .env line**.
3. Run one test checkout. Check that it appears in [Transactions](https://pay.railor.xyz/dashboard/transactions) as confirmed.

The prompt never contains your key, and the key never reaches the browser. Review the change before you deploy it, like any other code.

### Choose an integration {#why-arc-pay}

A studio that bills a client once and a SaaS app that unlocks seats have different integration needs. Choose the smallest workflow that gives you a reliable order record.

- **Payment link or QR** — create a checkout in the dashboard. Share a link in a message or display its QR code. Both open the hosted checkout.
- **Invoice** — use the dashboard when a customer needs itemized charges, an invoice number and a record of the balance.
- **Product API** — store a fixed price once and create a new checkout for each buyer. Use this for plans, license packs or downloadable goods.
- **Payments API** — calculate a price on your server for each order. Use this for a cart, a usage bill or a one-off service.

#### What the gateway handles

Railor Pay checks the submitted transfer against the payment and reports its status. Your app owns pricing, customer identity, cancellation rules and delivery. A signed event tells you when to check the order.

For a 100 USDC order at a 0.5% platform fee, the fee is 0.50 USDC and the merchant share is 99.50 USDC. Network costs are separate. [Choose a destination](#payouts-balances) before quoting a customer.

### Keys and permissions {#account-management}

Give each server its own key, with only the permissions it needs. A business can have up to 50 active keys. A key can also be limited to one [project](#projects), so it never sees the products or payments of another. A key beginning with `pay_` is a secret. Never include it in a browser bundle, a mobile app, a checkout link, a support ticket or an AI prompt.

#### Request headers

```http
Authorization: Bearer <server-key>
Content-Type: application/json
```

The examples below read the key from the environment. The key determines the payment mode. Omit `isTest` unless you need to assert a mode. A conflicting value causes a validation error.

#### Permission checklist

- `payments:create` creates a payment. `payments:read` retrieves it. `payments:manage` controls management actions such as expiration.
- `payments:read` also lists payments with `GET /api/payments`.
- `products:read` reads the catalog. `products:write` creates and edits products. A product checkout needs both `products:read` and `payments:create`.
- `wallets:override` allows a receiving wallet override. Leave it off when using the saved merchant wallet.
- `projects:read` reads projects. `projects:write` creates and edits them and verifies their domains.
- `webhooks:manage` adds and removes webhooks. It needs a live key.

A key can never create another key, open another business or change receiving wallets. Those need a signed-in person.

#### Check a key

`GET /api/me` works with every key. It returns the business, the project if the key has one, the mode and the permissions. Use it as the first call after a deploy.

```json
{
  "mode": "test",
  "permissions": ["products:read", "products:write", "payments:create", "payments:read", "projects:read"],
  "business": { "id": "2c1f0f3e-6f0c-4a55-9a39-0f3a6c1b7d10", "name": "Acme Ltd", "verified": false },
  "project": { "id": "7d0b2f4c-1a9e-4d7b-8c55-5b1f3f0e9a21", "name": "Acme CRM", "domain": "acme.com" }
}
```

#### Go live

Verify the business, save the production wallet and replace the test key in the server environment. Check that the production catalog and webhook URL belong to the same merchant. Keep separate order records for test and live traffic.

### Migration from ArcPay Systems {#migrate-to-railor-pay}

ArcPay Systems is now Railor Pay. Move one test checkout through your integration before changing production configuration.

1. Replace legacy SDK imports with `railorpay` and install the package for your runtime from the [quickstart](#introduction).
2. Update the API origin to `https://pay.railor.xyz`. Keep the `/api` prefix in request paths.
3. Store a scoped server key in `RAILOR_PAY_SECRET_KEY`. Do not copy an old browser key into server code.
4. Keep existing order IDs and payment IDs. Check an existing order before creating a replacement.
5. Continue verifying the `x-arc-signature` header. The legacy header name is intentional.

#### Rollback

Keep your previous deployment configuration available until an existing customer and a new test customer can both complete checkout. If a payment status is unclear, retrieve the original payment before retrying.

## Using Railor Pay

### Set up your account {#account-setup}

Get from a new account to your first test payment in about five minutes. You need an email address and the public address of a wallet that can receive USDC or EURC.

#### Sign in

Open [Sign in](https://pay.railor.xyz/login) and enter your work email. Railor Pay emails you a one-time code. You can also continue with Google or GitHub, or use a password.

Signed up with a wallet? Choose **Sign in here** under the form, or open [Wallet sign-in](https://pay.railor.xyz/login?method=wallet). It only proves that you own the address and never moves funds.

![Sign-in page with a work email field and Google, GitHub and password options beside a coastal railway at dusk](/images/docs/login.webp "Sign in")

#### Add a receiving address

A note with a red marker stays under the header until Railor Pay knows where to send your money. Choose **Add address**, or open **Settings → Receiving wallets**.

1. Paste the public address of the wallet that should receive payments. It starts with `0x`.
2. Choose **Review address**. Check every character against your wallet app, then confirm.

You do not need to connect the wallet or sign anything. Never paste a private key or recovery phrase into any form.

![Receiving wallets settings with an address field and a Review address button](/images/docs/receive-address.webp "Receiving wallets")

#### Follow the setup steps

**Overview** shows four steps under **Getting started**: receiving wallet, business profile, account activation and first invoice. The next step stands out, and finished steps say **Done**. The panel disappears once all four are done.

![Getting started panel on the overview with four setup steps](/images/docs/getting-started.webp "Getting started")

Test payments work as soon as you add an address. To accept real money, link a wallet and [activate your business](https://pay.railor.xyz/activate). See [Test and live mode](#test-and-live).

### Read your overview {#dashboard-overview}

**Overview** answers three questions: how much you sold, whether payments are going through and what to do next.

#### Check your numbers

**Confirmed volume** adds up confirmed payments in the selected asset. Switch between USDC, EURC and USYC with the buttons below the total. **Transactions**, **Average settlement**, **Average payment** and **Fees earned** use the same mode and asset.

![Overview with confirmed volume, transaction count, settlement time and quick links](/images/docs/overview.webp "Overview")

The chart shows daily volume for the last 30 days. **Paid or failed** compares finished payments only. Open checkouts are not counted as failures.

#### Start a sale

Use **Create payment** or the **Payment link**, **Invoice** and **QR code** shortcuts below the total. On a phone, press **+**. **Recent payments** lists the latest activity. Choose **View all** to open [Transactions](#transactions-guide).

### Test and live mode {#test-and-live}

Every workspace has a test mode and a live mode. Test payments use Arc Testnet and test tokens, so no real money moves. Live payments move real USDC or EURC.

#### Switch modes

Use the **Test** and **Live** switch in the top bar. The note under the header shows the current mode:

- **Test mode** — amber marker. Links, invoices, QR codes and API keys created here only accept test funds.
- **Live mode** — green marker. New checkouts accept real funds.

![Header with the test and live switch, notification bell and the test mode note](/images/docs/mode-bar.webp "Mode switch")

Payments, links and keys belong to the mode they were created in. A test link stays a test link after you switch. Create a new link once you are live.

#### Before you go live

1. Run one test payment from checkout to **Confirmed** in [Transactions](#transactions-guide).
2. Link the wallet that should receive real funds, then complete [activation](https://pay.railor.xyz/activate).
3. Switch to live mode and create a live API key if your server creates checkouts. See [Keys and permissions](#account-management).

### Notifications and alerts {#notifications-guide}

Railor Pay tells you what needs attention in two places: the notes under the header and the bell.

#### Notes under the header

A note appears under the header when something blocks payments. A red marker means customers cannot pay you yet, for example because there is no receiving address. An amber marker means a step is needed before going live. Each note links to the right page. The note disappears when the step is done.

![A note asking for a receiving address above the test mode note](/images/docs/alerts.webp "Notes under the header")

#### The bell

The number on the bell counts unread updates plus open setup tasks. Open it to see:

- **To do** — the setup steps that still block payments.
- **Payment received** — the amount and the payment reference.
- **Payment failed** — the amount and the reason, such as an expired checkout or a transfer that was never sent.

![Notification panel with received and failed payments](/images/docs/bell.webp "Notifications")

Choose **Mark all read** to clear the count. Setup tasks stay until they are done.

### Create a payment link {#payment-links-guide}

A payment link is a hosted checkout page you can send in a chat, an email or a social post. Use one when you know the amount.

#### Create the link

1. Open [Links](https://pay.railor.xyz/dashboard/payment-links) and choose **Create payment link**.
2. Choose where the payment settles: USDC on Arc, Base or Solana, or EURC on Arc.
3. Enter the amount and what it is for.
4. Optionally add the customer's email. Open **Pictures, expiry and your fee** for up to two product images, an expiry in minutes and your own fee percentage. Without an expiry, the checkout closes after 30 minutes.
5. Choose **Create payment link**.

![Create a payment link dialog with settlement choices, amount and description](/images/docs/link-dialog.webp "Create payment link")

#### Share and follow it

Choose **Copy link** or **Share** on the new row. The status shows where each link stands:

- **Open** — waiting for the customer.
- **Awaiting transfer** — the customer started paying. Leave it open.
- **Paid**, **Failed**, **Expired** or **Refunded** — the link is closed. Choose **View payment** for details.

![Payment links list with Open, Awaiting transfer and Paid statuses](/images/docs/links.webp "Payment links")

To put a pay button on your website, choose **Share**, then **Copy pay button (HTML)** and paste it where the button should go. It is a plain link, so it works in site builders that block scripts.

A link pays once. For a price many people pay, use a [product](#products) or a [QR code](#qr-guide).

### Send an invoice {#invoices-guide}

An invoice gives a client a numbered bill with a **Pay** button. Use one for services, retainers and anything with a due date.

#### Create the invoice

1. Open [Invoices](https://pay.railor.xyz/dashboard/invoices) and choose **Create invoice**.
2. Enter the amount in USDC, the customer's email and, optionally, their name and a description.
3. Choose **Create invoice**. Railor Pay copies the invoice link to your clipboard.

![Create an invoice dialog with amount, customer email, name and description](/images/docs/invoice-dialog.webp "Create invoice")

Send the link to your client. To copy it again, choose **Copy link** on the invoice. Premium workspaces can also email the invoice directly.

#### What your client sees

The invoice shows your business name, the client's details and the total due. **Pay** opens a Railor Pay checkout for the exact amount. The checkout stays open for 30 days. If it expires, the same button opens a new one.

![Invoice with the business name, bill-to details, total due and a Pay button](/images/docs/invoice-page.webp "Invoice")

#### Track payment

When the payment confirms, the invoice changes to **Paid** automatically. **Overdue** invoices are past their due date. If a client pays another way, choose **Mark paid**. Railor Pay also creates a paid invoice for every confirmed payment that has a customer email, so each sale has a receipt.

![Invoice list with sent and paid invoices](/images/docs/invoices.webp "Invoices")

### Take payments in person {#qr-guide}

A QR code opens a checkout on the customer's phone. Print it at a counter or show it on a screen.

#### Create a QR code

1. Open [QR codes](https://pay.railor.xyz/dashboard/qr-codes) and choose **Create QR code**.
2. Choose **Fixed price** for one item, or **Customer chooses** for tips and donations.
3. Add a description, such as "Coffee & pastry", and create the code.

![QR codes, some with a fixed price and some with an open amount, with download, copy, color and share actions](/images/docs/qr.webp "QR codes")

Use the buttons under a code to download a printable image, copy its link, change its colors or share it. Test codes carry a **Test** label so nobody pays them by mistake.

#### At the counter

The customer scans the code, picks their network and pays from their wallet. Check that the payment shows **Paid** in [Transactions](#transactions-guide) before handing over the goods. A screenshot of a wallet is not proof of payment.

### What your customer sees {#checkout-guide}

Every link, invoice, QR code and API checkout opens the same hosted page on `pay.railor.xyz`.

#### The checkout page

The left side shows your business name, the amount and the description. The customer sees one total. The right side has two tabs:

- **Scan QR** — open by default on a computer. The customer scans it with their phone camera or wallet app and pays there. A timer shows when the checkout expires, and the page updates by itself once the payment confirms.
- **Pay with wallet** — open by default on a phone. The customer chooses where their USDC is (Arc, Base, Solana or Ethereum), adds an email for a receipt and connects a wallet.

![Hosted checkout with the order summary on the left and the scan-to-pay QR open on the right](/images/docs/checkout.webp "Checkout")

The customer sees one total and pays exactly that. The 0.5% Railor Pay fee comes out of your share and shows on the payment in your dashboard, not on the checkout. Network fees are paid by the customer's wallet unless you sponsor gas.

![Checkout on a phone with the amount, the Scan QR and Pay with wallet tabs, and the Connect wallet button](/images/docs/checkout-mobile.webp "Checkout on a phone")

To show your own logo and button color, see [Brand your checkout](#branding-guide).

### Track payments and refunds {#transactions-guide}

[Transactions](https://pay.railor.xyz/dashboard/transactions) lists every payment in the current mode, newest first.

#### Read the list

Filter by **Paid**, **Pending**, **Open** or **Failed**, or search from the top bar by email, amount or payment ID. **Transaction** links to the on-chain transfer. Choose **Export CSV** for your accounts.

![Transactions list with customer, amount, status, transaction link and date](/images/docs/transactions.webp "Transactions")

Statuses mean:

- **Open** — checkout created, nobody has paid yet.
- **Pending** — a transfer was submitted and is being checked.
- **Paid** — confirmed on-chain. Safe to deliver.
- **Failed** — the transfer did not complete. Open the payment to see why.
- **Expired** — the checkout closed before anyone paid.
- **Refunded** — you returned the money.

#### Refund a payment

Railor Pay never holds your funds, so refunds come from your own wallet.

1. Open the paid payment and enter the refund amount and an optional reason.
2. Choose **Create refund**, then send that amount to the customer's wallet.
3. Paste the transfer's transaction hash and choose **Record transfer** so the refund shows as complete. Railor Pay checks that the exact amount reached the customer. A part refund leaves the payment marked as paid.

![Payment details with amount, customer, your net after fees, wallets and transaction link](/images/docs/payment-detail.webp "Payment details")

### Customers and reports {#customers-reports}

#### Customers

[Customers](https://pay.railor.xyz/dashboard/customers) groups payments by email. Each row shows the number of payments, the total spent and the last payment date. A customer appears after their first payment with an email.

![Customer list with payment count, total spent and last payment date](/images/docs/customers.webp "Customers")

#### Reports

[Reports](https://pay.railor.xyz/dashboard/reports) shows paid volume, payments, the share that went through and the average payment for the last 7, 30 or 90 days, one currency at a time. **Went through** compares finished payments only. Choose **Export CSV** to download it.

![Reports with paid volume per day over 30 days](/images/docs/reports.webp "Reports")

Do not add USDC and EURC together without a dated exchange rate. See [Reconcile transactions](#transactions).

### Brand your checkout {#branding-guide}

Show your business on checkout and receipts instead of the Railor Pay name.

1. Open **Settings → Checkout design**.
2. Turn on **Use my brand**.
3. Pick a button color and add a support email for customers.
4. Check the preview on the right, then choose **Save design**.

![Checkout design settings with a live preview of the branded pay button](/images/docs/branding.webp "Checkout design")

The logo and name come from your business profile under **Settings → Business**. Checkout stays on the Railor Pay domain, so customers always see a secure, known address.

Selling more than one product? Give each its own name, logo and color with [projects](#projects).

### API keys and webhooks in the dashboard {#developer-settings}

Developers manage server access under **Developers** in the sidebar.

#### API keys

[API access](https://pay.railor.xyz/developers/api-keys) lists every key with its project, permissions and last use. Switch to **Test** or **Live**, choose **Create key**, name it after the server that will use it, then pick a project and what it may do. **Run my app** fits most servers: it creates products and takes payments.

The key is shown once. Choose **Copy .env line** and paste it into your server's `.env`. To replace a key without downtime, create the new one, deploy it, then revoke the old one. Want an assistant to do the wiring? Use the [one-prompt setup](#ai-setup).

![API access page with a list of keys, their projects and permissions](/images/docs/api-keys.webp "API access")

#### Webhooks

[Webhooks](https://pay.railor.xyz/developers/webhooks) sends a signed request to your server when a payment confirms or fails. Choose **Add endpoint**, enter your HTTPS URL and pick the events. Pick a project to receive only that project's payments. The signing secret is shown once, so save it on your server. **Recent deliveries** shows each event and its result. To check signatures, see [Verify a signature](#verify-webhook).

![Webhooks page with endpoints and recent deliveries](/images/docs/webhooks.webp "Webhooks")

### Projects {#projects}

A project is one product or website inside your business. Each has its own name, logo, color, domain, products, keys and webhooks. Payments from all projects settle to the same business.

#### Add a project

1. Open [Projects](https://pay.railor.xyz/dashboard/projects) and choose **Add project**.
2. Enter the name customers know and its website.
3. Verify the domain, then set the logo and color.
4. Choose **Create API key** on the project page. That key works for this project only.

![Project page with domain verification and a checkout preview](/images/docs/project.webp "Project")

#### Verify the domain

Live checkouts show a project's name, logo and color only after you prove you own its domain. This stops anyone from opening a checkout under your name. Test checkouts always show the project.

Publish the code from the project page in one of two ways, then choose **Check now**:

- **DNS record** — a TXT record named `_railorpay.acme.com` with the value `railorpay-verify=…`. A new record can take a few minutes to be visible.
- **File** — a text file at `https://acme.com/.well-known/railorpay.txt` with the same value.

Keep the record in place. If you change the domain, verify the new one.

#### Archive a project

**Archive** on the project page revokes its keys, hides its products and stops its webhooks. Past payments stay in your records.

#### Use the API

These routes need a key for the whole business with `projects:read` or `projects:write`. A project key can read and edit its own project.

- `GET /api/projects` lists projects.
- `POST /api/projects` creates one. Send `name` and optionally `domain`, `logoUrl`, `color` and `supportEmail`. The response includes `verification.dns` and `verification.file`.
- `PATCH /api/projects/:id` changes it.
- `POST /api/projects/:id/verify-domain` looks for the code. HTTP 422 means it was not found, and the response repeats what to publish.
- `DELETE /api/projects/:id` archives it.

```javascript
const project = await pay.projects.create({ name: "Acme CRM", domain: "acme.com" });
console.log(project.verification.dns); // publish this record
await pay.projects.verifyDomain(project.id);
```

A project with a verified domain can only be changed by a live key or a signed-in person.

### Several businesses {#businesses}

Use a second business when the money belongs to a different legal entity. Payments, wallets, keys, verification and reports are fully separate.

![Business switcher open in the sidebar](/images/docs/businesses.webp "Business switcher")

1. Open the business name at the top of the sidebar and choose **Add a business**.
2. Enter its legal name. You land in the new business straight away.
3. Add a receiving wallet and verify the business before going live. Use a different wallet for each business.

Switch at any time from the same menu. One login can hold up to 10 businesses. API keys belong to the business they were created in.

**Project or business?** Same company, another product: add a project. Another company: add a business.

## Payments API

### Create a payment {#create-payment}

`POST /api/payments/create` · Requires `payments:create`.

Create a hosted checkout from your server. The API key selects test or live mode. Start with a test key and a verified receiving wallet.

#### Authentication

Send `Authorization: Bearer $RAILOR_PAY_SECRET_KEY` and `Content-Type: application/json`. Replace the sample order reference for each new purchase.

```bash
curl --fail-with-body https://pay.railor.xyz/api/payments/create \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount":"100.00","currency":"USDC","description":"Pro upgrade","idempotencyKey":"order-1048"}'
```

#### Request body

- `amount` is required. Send a positive decimal **string**, with up to 12 digits before the decimal and six after it. Exclude symbols, commas and exponents.
- `idempotencyKey` identifies a single purchase. Keep the same value when retrying an unchanged request.
- `description` is an optional label for the order.
- `currency` defaults to `USDC`. Use `EURC` for a euro-denominated Arc payment.
- `customerEmail` is optional. A receipt address does not establish account ownership.
- `expiresInMinutes` is a positive whole number. Decide how your app handles expired carts.
- `metadata` is a JSON-encoded string. See [order metadata](#metadata-guide).
- `paymentChainId` and `solanaWallet` depend on the [settlement route](#payouts-balances).

#### HTTP 200 · example response fields

```json
{
  "id": "bfec790a-31c9-4d02-87ef-b4f91aaa1001",
  "amount": 100,
  "currency": "USDC",
  "checkout_url": "https://pay.railor.xyz/checkout/bfec790a-31c9-4d02-87ef-b4f91aaa1001"
}
```

Store `id` and the agreed price before redirecting. The response also includes status and timestamps. Treat `checkout_url` as opaque. Do not build a payment URL from the order number.

#### Retry safely

If a connection drops before you receive the response, retry with the same body and `idempotencyKey`. Never reuse a key for a changed amount, customer, destination or mode. Serialize concurrent attempts for one order in your own database.

### Retrieve a payment {#get-payment}

`GET /api/payments/:id` · Requires `payments:read` for a merchant lookup.

Set `PAYMENT_ID` to the ID returned by the create request. Use the same merchant and mode.

```bash
curl --fail-with-body "https://pay.railor.xyz/api/payments/$PAYMENT_ID" \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY"
```

#### HTTP 200 · example response fields

```json
{
  "id": "bfec790a-31c9-4d02-87ef-b4f91aaa1001",
  "amount": "100.00",
  "currency": "USDC",
  "status": "pending",
  "isTest": true,
  "explorerLink": null
}
```

#### Interpret the result

- **Created or pending** — keep the order open. Wait for a signed event or check again with increasing delays.
- **Confirmed** — match the ID, currency, expected amount, network and receiving wallet to your stored order. Only then grant access.
- **Failed or expired** — keep the order unpaid. If the buyer reports a debit, reconcile the transaction before issuing another link.

A response can include `txHash` and `explorerLink`. The explorer helps with investigation. A transaction hash alone is insufficient proof of payment.

### List payments {#list-payments}

`GET /api/payments` · Requires `payments:read`.

Returns the newest payments in the key's mode. A project key returns that project's payments only.

```bash
curl --fail-with-body "https://pay.railor.xyz/api/payments?status=confirmed&limit=50" \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY"
```

Filter with `status` and `projectId`. Page with `limit`, up to 100, and `offset`. The response has an `items` array.

### Submit a wallet transfer {#submit-payment-tx}

`POST /api/payments/submit-tx` · Public checkout submission.

Hosted checkout handles this request for you. Only use this route when implementing your own wallet flow. Never put a merchant key in wallet code.

#### Required fields

Send the payment UUID in `paymentId`, the submitting address in `payerWallet` and the actual transaction hash or Solana signature in `txHash`. An Arc or Base payment also needs `payerSignature`, and `platformFeeTxHash` for the separate processing fee transfer. The payer signs this text once, before paying. A Solana payment needs neither: its transaction carries a memo with `railorpay:` and the payment ID.

```javascript
const payerSignature = await wallet.signMessage({ message: [
  "Start my Railor Pay payment",
  `Payment: ${paymentId}`,
  `Chain: ${chainId}`,
  `Paying from: ${payerWallet.toLowerCase()}`,
  "Signing is free and does not move any money."
].join("\n") });

// Send both transfers, then:
const response = await fetch("/api/payments/submit-tx", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ paymentId, payerWallet, payerSignature, txHash, platformFeeTxHash })
});
if (!response.ok) throw new Error("Check the original transfer before retrying");
```

This example assumes the checkout origin and values returned by your wallet. The server verifies the transfer. Your application server must still [retrieve the payment](#get-payment) before releasing the order.

### Settle to a wallet {#payouts-balances}

Choose the token and network your business wants to receive. For a catalog checkout use the product destination. For a direct API request use the matching currency and chain identifier.

#### Supported routes

- **Arc** — `USDC` or `EURC`. Use `5042002` for test and `5042` for live.
- **Base** — `USDC_BASE` for products. Direct API calls use USDC with `84532` for Base Sepolia or `8453` for Base mainnet.
- **Solana** — `USDC_SOLANA` for products. Direct API calls use USDC with Railor Pay identifiers `103` for devnet or `101` for mainnet. Supply the receiving `solanaWallet`.

Check that the route is enabled for your workspace. A token on the wrong network may have the same ticker. Always verify the network as well as the token.

#### Funding versus payment

Circle CCTP transfers USDC between supported networks. It does not exchange USDT for USDC or convert dollars into euros. A customer who bridges funds to their own wallet still has to pay the checkout. Confirmation time varies by network.

### Order metadata {#metadata-guide}

Keep your own order ID alongside Railor Pay’s payment ID. Add a short, non-sensitive reference to help your team trace orders. For direct payments, encode metadata once before serializing the request body.

```javascript
const request = {
  amount: "100.00",
  currency: "USDC",
  idempotencyKey: "order-1048",
  metadata: JSON.stringify({ orderId: "1048", plan: "pro" })
};
```

Invalid metadata can be discarded during payment creation. Store the authoritative order mapping on your server. Never use customer-supplied metadata to decide who gets access or how much to charge.

## Products and billing

### Create a product {#products}

`POST /api/products` · Requires `products:write`.

A product keeps the price on your server side of checkout. For example, sell a Pro license for 100 USDC and let the customer choose only the quantity. Prefer clicking? Add the same product under [Products](https://pay.railor.xyz/dashboard/products).

```bash
curl --fail-with-body https://pay.railor.xyz/api/products \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"Pro license","price":"100.00","destination":"USDC"}'
```

![Products page with prices, projects and checkout links](/images/docs/products.webp "Products")

A successful request returns HTTP 201 with the product. Save its `id`. The name must be 1–150 characters. Price is a positive decimal string with up to six fractional digits. Optional fields include `description`, an HTTPS `image` URL, `active`, `projectId` and a Solana receiving address. A project key fills in `projectId` by itself.

#### Read or change your catalog

- `GET /api/products?limit=50&offset=0` returns an `items` array. Increase the offset by the number of records received. The maximum page size is 100.
- `GET /api/products/:id` reads one product. Both read routes require `products:read`.
- `PATCH /api/products/:id` accepts changed fields with `products:write`. Send `{"active":false}` to stop creating new checkouts for this product.

Test and live catalogs are separate. A missing product can mean that your key is in the wrong mode. [Create a product checkout](#product-checkout) with the saved ID.

### Sell a product {#product-checkout}

`POST /api/products/:id/checkout` · Requires `products:read` and `payments:create`.

Set `PRODUCT_ID` to the ID from the create response. Your server decides which product the buyer may purchase. Validate the quantity against your inventory before calling Railor Pay.

```bash
curl --fail-with-body "https://pay.railor.xyz/api/products/$PRODUCT_ID/checkout" \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"quantity":2,"idempotencyKey":"order-1049"}'
```

Quantity defaults to one and must be a whole number from 1 through 10,000. You may also include `customerEmail`. The product supplies the unit price and settlement destination.

HTTP 201 includes the payment `id`, `checkout_url`, amount, currency and status. Two 100 USDC licenses should create a 200 USDC payment. Compare the returned total to the saved order before forwarding the buyer.

### Payment links and QR codes {#one-time-payments}

A shared checkout works for a sale over chat, an invoice or a payment at the counter. A QR code contains the checkout URL. Scanning it starts the payment flow.

1. Create a link in [Payment links](https://pay.railor.xyz/dashboard/payment-links) or make a [payment request](#create-payment).
2. Check the amount, asset, merchant name and expiration. Send the returned URL or encode that exact URL into a QR code.
3. Let the buyer approve the payment in their own wallet. Keep the checkout open during confirmation.
4. Check the matching payment in your dashboard or on your server. A screenshot or a successful scan is insufficient proof.

For a fixed display at a counter, use [QR codes](https://pay.railor.xyz/dashboard/qr-codes). For an order tied to one customer, generate a fresh checkout for that order.

### Subscriptions and renewals {#subscriptions-feature}

Start in [Subscriptions](https://pay.railor.xyz/dashboard/subscriptions). Availability depends on the deployment and your account. A scoped `pay_` key does not currently include a subscription scope.

#### Decide what the customer approves

A one-time payment purchases one period of service. A subscription requires separate authorization for future charges. Do not treat the first transfer or a connected wallet as consent to renew.

Where enabled, the subscription flow supports monthly or yearly intervals, a customer email, a positive decimal amount and an optional grace period of 1–30 days. Check the subscription’s authorization state before enabling renewal.

#### Handle interrupted renewals

Keep the last paid-through date, the current authorization and the next billing date separately. Pausing prevents your billing job from requesting another period. For a failed renewal, follow your grace policy and show the customer a recovery link. Reconcile any outstanding transfer before asking for another payment.

### Usage-based billing {#usage-based-billing}

Your app measures usage. Railor Pay collects the total that your server submits. Suppose an account used 1,250 requests with 1,000 included and a price of 0.02 USDC per extra request.

1. Close the period and snapshot the meter readings.
2. Subtract the allowance. The 250 billable requests cost 5.00 USDC.
3. Create a [payment](#create-payment) with `amount` set to `"5.00"` and a unique order key for this account and period.

Keep quantities and calculations in your billing ledger. If the total is zero, mark the period complete locally. A payment request requires a positive amount.

### Seat-based billing {#seat-based-billing}

Use a product for the price of one seat. Count billable members on your server at the cutoff you agreed with the customer. Exclude pending invitations unless the contract charges for them.

For a team of five at 20 USDC per seat, create a [product checkout](#product-checkout) with `quantity` set to `5`. Save the five-seat snapshot and the 100 USDC total with the order.

Decide how to handle mid-period changes before invoicing. A seat added after checkout starts belongs on a new adjustment or the next billing period. Reusing the previous payment ID for a different seat count makes reconciliation ambiguous.

### Base price plus usage {#hybrid-billing}

Combine fixed charges and usage on your server. For example, start with a 49 USDC plan, add 8 USDC in overages and apply a 5 USDC credit. The checkout amount is `"52.00"`.

Save each line item and the version of your pricing rules. Show the customer a breakdown before checkout and pass the final amount to the [payments endpoint](#create-payment).

If late usage arrives after the bill closes, put it in a new adjustment. Keep the original order unchanged so a delayed confirmation can still be matched to its original amount.

### Discounts and credits {#discounts}

Apply discounts before creating a payment. Check the discount’s expiry, customer eligibility and redemption count on your server. Never accept a discounted total straight from the browser.

For a 10% discount on 100 USDC, the customer pays 90 USDC. At the 0.5% platform rate, the processing fee is 0.45 USDC and the merchant share is 89.55 USDC before separate network costs.

Store the original price, discount and final price on the order. Reserve single-use codes while checkout is pending, then finalize the redemption once when payment is confirmed.

## Webhooks and fulfillment

### Connect a webhook {#webhooks}

A webhook lets your server learn about a payment even if the buyer closes the checkout tab. Use a public HTTPS endpoint that can read the original request bytes.

1. Open [Webhooks](https://pay.railor.xyz/developers/webhooks) in the merchant dashboard. A live key with `webhooks:manage` can do the same with `POST /api/webhooks/subscriptions`.
2. Enter your HTTPS receiver URL and subscribe to the payment confirmation event. Store the subscription signing secret separately from your API key.
3. Send a test delivery. Verify the signature before parsing JSON and confirm your endpoint returns a successful HTTP response. A failed delivery is tried up to three times within a few seconds. If your server is still down, it is tried up to four more times over about 17 hours. Every try carries the same `idempotencyKey`, so handle a repeated key once.
4. For a real confirmation, match the payment ID against your stored order and [verify the payment](#get-payment).

#### Example event fields

```json
{
  "type": "payment.succeeded",
  "data": {
    "id": "bfec790a-31c9-4d02-87ef-b4f91aaa1001",
    "amount": "100.00",
    "currency": "USDC",
    "status": "confirmed"
  }
}
```

This is an abbreviated example, not a signed test fixture. A receiver subscribed to them also gets `payment.confirmed` and `payment.intent.completed` for the same transfer. Deduplicate by payment and business action, even when event names differ.

### Verify a signature {#verify-webhook}

Use the webhook subscription secret and the exact request bytes. The `x-arc-signature` header contains a hexadecimal HMAC-SHA256 digest. Reformatting JSON, changing whitespace or parsing before verification can invalidate the signature.

#### Node.js

```javascript
import { createHmac, timingSafeEqual } from "node:crypto";

function signatureValid(rawBody, signature, secret) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature ?? "")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
```

#### Python

```python
import hashlib
import hmac

def signature_valid(raw_body: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature or not signature.isascii():
        return False
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.lower())
```

Reject invalid signatures. For a valid request, durably record the event before acknowledging it. Process fulfillment separately so a slow downstream service does not trigger duplicate deliveries. A valid signature alone does not prevent replay.

### Grant paid access {#entitlements}

An entitlement is a permission in your application, such as Pro access or two more seats. The gateway reports a transfer. Your application decides what it buys.

1. Find the order by its stored payment ID. Reject unknown payments.
2. Retrieve the payment with your server key and compare mode, amount, currency, network and wallet to your saved expectations.
3. In one database transaction, mark the order paid and record the grant. Enforce uniqueness on the payment ID and grant type.
4. On a duplicate event, return success without granting access again.

If the app crashes after writing the grant but before sending a welcome email, retry the email separately. Never issue a second grant to recover a missed notification.

### Customer identity {#customers}

Use the signed-in account ID from your own application. An order can have a billing email, a payer wallet and a beneficiary account that belong to different people.

For example, a finance team may pay for a developer’s workspace. Attach the workspace ID to the order before creating checkout. Use the receipt email for communication and the wallet address for transaction tracking.

When a customer changes email, preserve the internal account ID. For support requests, verify ownership before revealing an invoice or transaction history.

### Reconcile transactions {#transactions}

Open [Transactions](https://pay.railor.xyz/dashboard/transactions) to review payments, or retrieve an individual payment from your server. The dashboard list uses your merchant session.

#### Reconcile one sale

Start with the invoice or order reference. Locate its payment ID, compare the expected currency and amount, then record the confirmed transaction hash and network. A payment can have multiple delivery attempts but should appear once in your sales ledger.

#### Close a period

Group confirmed orders by token and network. Keep gross sales, platform fees and net receipts in separate columns. Track pending orders separately and carry them forward. Do not add EURC and USDC into one total without a dated exchange rate.

## Troubleshooting

### HTTP errors and retries {#error-codes}

Inspect the HTTP status and the response body. A gateway or proxy can return plain text. Check the content type before assuming a JSON error.

- **400** — check decimal strings, valid addresses, required fields and mode. Correct the payload before retrying.
- **401** — check that the server sent its key and that the key was not revoked. Dashboard-only routes require a signed-in session.
- **403** — check permissions, live verification and whether the action is allowed in test mode.
- **404** — check the object ID, merchant, mode and product availability.
- **409** — inspect the order’s idempotency key and destination. Look up the previous payment before creating another.
- **429** — slow down. The limit is 100 requests a minute. Wait the number of seconds in `Retry-After` and add jitter to retries.
- **425** — the network has not confirmed the transaction yet. Send the same request again in a few seconds.
- **5xx or timeout** — save the request reference, check the original order and retry only safe operations with bounded backoff.

For support, include the time, mode, endpoint, status and payment ID. Redact credentials and personal information.

### A buyer paid but the order is pending {#transaction-failures}

First ask for the transaction hash and network. Do not ask for a recovery phrase or another transfer.

#### Check the chain

Confirm that the transaction succeeded on the selected network. Compare the token, amount and destination to the original checkout. A transfer to the buyer’s own address may be a wallet funding step.

#### Check the order

Retrieve the payment using the original key mode. If it is confirmed, inspect webhook delivery and the fulfillment record. If the payment is pending, preserve the hash and investigate before issuing another checkout.

If a transfer went to the wrong address or network, keep the order unpaid until reviewed. Do not promise recovery of a confirmed blockchain transfer.

### Checkout will not open {#problem-with-payment-gateway}

Use the full `checkout_url` returned by the API. Check whether the link expired, the product was disabled or a messaging app truncated the URL.

If the page opens but the wallet cannot connect, compare the selected chain to the checkout network. On mobile, try the wallet’s own browser or a supported connection flow. Check the wallet has enough of the payment asset and the network’s gas token.

If checkout creation itself fails, reproduce the request from your backend with a test key and consult [HTTP errors](#error-codes).

### Missing or repeated notifications {#arc-pay-problem-solutions}

Check webhook delivery history, the selected event, the response status and the URL registered for that merchant. A login page, redirect or proxy error can prevent your receiver from seeing the request.

For signature failures, compare the exact body bytes and the subscription secret. Check whether your framework parsed the JSON first. For duplicate events, inspect the unique grant record and return success for an already completed action.

If no event arrived, use the stored payment ID to [reconcile the order](#transactions). Never mark an order paid solely because the delivery endpoint returned success.

### Integration changes {#changelog}

#### SDK 0.6.0

A business can hold several API keys, and each key can be limited to a project. The SDKs add `projects`, `webhooks`, `payments.list` and `me`. The JavaScript SDK now throws a `RailorPayError` with a `status`. Existing keys and calls keep working.

#### Railor Pay naming

Use `railorpay` for both SDKs. Existing integrations should review the [ArcPay migration guide](#migrate-to-railor-pay). Webhook signature headers retain their original names.

#### Product checkout and scoped keys

Catalog writes and payment creation are separate permissions. Add product read access to checkout services and restrict writes to catalog administrators.

#### Documentation for coding agents

Use the [documentation index](https://pay.railor.xyz/llms.txt) to locate a guide or download the [complete Markdown reference](https://pay.railor.xyz/llms-full.txt). Examples use placeholders. Never include customer data or a production key in an assistant prompt.
