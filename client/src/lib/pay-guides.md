# Railor Pay developer guide

Base URL: https://pay.railor.xyz

Railor Pay (formerly ArcPay Systems) creates hosted stablecoin checkouts. The merchant server creates an order. The buyer approves a transfer in a wallet. The merchant server verifies the payment before delivering the order.

## Getting started

### Your first checkout {#introduction}

Create a 100 USDC checkout for a Pro upgrade on Arc Testnet. You’ll need a merchant account, a test wallet and a server running Node.js or Python.

#### Prepare your workspace

1. Open [Receiving wallets](https://pay.railor.xyz/dashboard/settings#wallets) and verify your receiving address. Use an EVM wallet on Arc Testnet.
2. Open [API access](https://pay.railor.xyz/developers/api-keys). Select test mode and enable `payments:create` and `payments:read`.
3. Save the key as `RAILOR_PAY_SECRET_KEY` in your server environment. Restart your application after updating its environment.

Keep the key on your server. Never paste it into browser code or share it in a support request.

#### Install the SDK and create a checkout

Download the package for your runtime. Run the install command from the folder containing the download.

**Node.js** · [Download JavaScript SDK](https://pay.railor.xyz/sdk/railorpay-0.5.0.tgz)

```bash
npm install ./railorpay-0.5.0.tgz
```

Save this as `checkout.mjs` and run `node checkout.mjs` on the server.

```javascript
import { checkout } from "railorpay";
const url = await checkout("100.00");
console.log(url);
```

**Python** · [Download Python SDK](https://pay.railor.xyz/sdk/railorpay-0.5.0-py3-none-any.whl)

```bash
python -m pip install ./railorpay-0.5.0-py3-none-any.whl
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

Use one server key with only the permissions your integration needs. A key beginning with `pay_` is a secret. Never include it in a browser bundle, a mobile app, a checkout link, a support ticket or an AI prompt.

#### Request headers

```http
Authorization: Bearer <server-key>
Content-Type: application/json
```

The examples below read the key from the environment. The key determines the payment mode. Omit `isTest` unless you need to assert a mode. A conflicting value causes a validation error.

#### Permission checklist

- `payments:create` creates a payment. `payments:read` retrieves it. `payments:manage` controls management actions such as expiration.
- `products:read` reads the catalog. `products:write` creates and edits products. A product checkout needs both `products:read` and `payments:create`.
- `wallets:override` allows a receiving wallet override. Leave it off when using the saved merchant wallet.
- Configure webhook delivery in the merchant dashboard. A dashboard session and an API key have different permissions.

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

### Submit a wallet transfer {#submit-payment-tx}

`POST /api/payments/submit-tx` · Public checkout submission.

Hosted checkout handles this request for you. Only use this route when implementing your own wallet flow. Never put a merchant key in wallet code.

#### Required fields

Send the payment UUID in `paymentId`, the submitting address in `payerWallet` and the actual transaction hash or Solana signature in `txHash`. For an EVM payment with a separate platform fee transfer include `platformFeeTxHash` when required.

```javascript
const response = await fetch("/api/payments/submit-tx", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ paymentId, payerWallet, txHash })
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

A product keeps the price on your server side of checkout. For example, sell a Pro license for 100 USDC and let the customer choose only the quantity.

```bash
curl --fail-with-body https://pay.railor.xyz/api/products \
  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"Pro license","price":"100.00","destination":"USDC"}'
```

A successful request returns HTTP 201 with the product. Save its `id`. The name must be 1–150 characters. Price is a positive decimal string with up to six fractional digits. Optional fields include `description`, an HTTPS `image` URL, `active` and a Solana receiving address.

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

1. Open [Webhooks](https://pay.railor.xyz/developers/webhooks) in the merchant dashboard. This setup uses your signed-in session.
2. Enter your HTTPS receiver URL and subscribe to the payment confirmation event. Store the subscription signing secret separately from your API key.
3. Send a test delivery. Verify the signature before parsing JSON and confirm your endpoint returns a successful HTTP response.
4. For a real confirmation, match the payment ID against your stored order and [verify the payment](#get-payment).

#### Example event fields

```json
{
  "type": "payment.confirmed",
  "data": {
    "id": "bfec790a-31c9-4d02-87ef-b4f91aaa1001",
    "amount": "100.00",
    "currency": "USDC",
    "status": "confirmed"
  }
}
```

This is an abbreviated example, not a signed test fixture. A receiver may also encounter `payment.intent.completed` for the same transfer. Deduplicate by payment and business action, even when event names differ.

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
- **401** — check that the server sent its key. Dashboard-only routes require a signed-in session.
- **403** — check permissions, live verification and whether the action is allowed in test mode.
- **404** — check the object ID, merchant, mode and product availability.
- **409** — inspect the order’s idempotency key and destination. Look up the previous payment before creating another.
- **429** — slow down. Follow `Retry-After` if supplied and add jitter to retries.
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

#### Railor Pay naming

Use `railorpay` for both SDKs. Existing integrations should review the [ArcPay migration guide](#migrate-to-railor-pay). Webhook signature headers retain their original names.

#### Product checkout and scoped keys

Catalog writes and payment creation are separate permissions. Add product read access to checkout services and restrict writes to catalog administrators.

#### Documentation for coding agents

Use the [documentation index](https://pay.railor.xyz/llms.txt) to locate a guide or download the [complete Markdown reference](https://pay.railor.xyz/llms-full.txt). Examples use placeholders. Never include customer data or a production key in an assistant prompt.
