# railorpay

Official RailorPay JavaScript/TypeScript SDK for accepting stablecoin payments.


[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Installation

```bash
npm install ./railorpay-0.5.1.tgz
```

## Quick Start

Connect a receiving wallet and set RAILOR_PAY_SECRET_KEY on your server. Start with a test key. Set RAILOR_PAY_BASE_URL to use a local gateway.

```javascript
import { checkout } from "railorpay";
const url = await checkout("100.00");
console.log(url);
```

Share the returned URL. The default currency is USDC. Pass `"EURC"` as the second argument for euros. Confirm payment through the API before fulfilling the order.

## Full client

```typescript
import { RailorPay } from "railorpay";

const railorpay = new RailorPay("your-api-key");

// Verify API connectivity
const ping = await railorpay.ping();
console.log(ping.status); // "ok"

// Create a payment (happy path - recommended)
const payment = await railorpay.payments.create({
  amount: "100.00",
  currency: "USDC",
  description: "Payment for order #123",
  customerEmail: "customer@example.com"
});

// Redirect customer to checkout
console.log(payment.checkout_url); // https://pay.railor.xyz/checkout/pay_...

// That's it! RailorPay handles:
// - Merchant wallet (uses your default)
// - Test/live mode (inferred from API key)
// - Payment chain (inferred automatically)
// - Settlement currency (defaults to USDC)
```

**No need to configure:**
- ❌ Merchant wallet (uses your default)
- ❌ Test/live mode (inferred from the saved pay_ key mode)
- ❌ Payment chain ID (inferred automatically)
- ❌ Settlement currency (defaults to USDC)

For advanced use cases, see `payments.createAdvanced()` below.

## API Reference

### RailorPay

Main SDK class.

#### Constructor

```typescript
new RailorPay(apiKey: string, baseUrl?: string)
```

- `apiKey`: Your Railor Pay API key
- `baseUrl`: Optional base URL (defaults to `https://pay.railor.xyz`)

### ping()

Verify API connectivity.

```typescript
const result = await railorpay.ping();
// { status: "ok", timestamp: "2024-01-02T10:00:00.000Z" }
```

### Payments

#### `create(data: SimpleCreatePaymentRequest): Promise<CreatePaymentResponse>`

Create a new payment (happy path - recommended for most users).

**Most users should use this method.** It only requires essential fields. All advanced fields are inferred automatically.

**Request:**
```typescript
{
  amount: string;              // Required: Payment amount (e.g., "100.00")
  currency?: string;          // Optional: Payment currency (default: "USDC")
  description?: string;       // Optional: Payment description
  customerEmail?: string;     // Optional: Customer email
}
```

**Example:**
```typescript
const payment = await railorpay.payments.create({
  amount: "100.00",
  currency: "USDC",
  description: "Order #123",
  customerEmail: "customer@example.com"
});
```

#### `createAdvanced(data: CreatePaymentRequest): Promise<CreatePaymentResponse>`

Create a new payment with full control (advanced users only).

**Most users should use `payments.create()` instead.** This method allows full control over all payment parameters.

**Request:**
```typescript
{
  amount: string;                    // Required: Payment amount
  merchantWallet?: string;            // Optional: Merchant wallet (uses default if not provided)
  currency?: string;                 // Optional: Payment currency (default: "USDC")
  settlementCurrency?: "USDC" | "EURC"; // Optional: Settlement currency (default: "USDC")
  paymentAsset?: string;              // Optional: Specific asset identifier
  paymentChainId?: number;           // Optional: Chain ID for payment
  conversionPath?: string;            // Optional: Conversion path JSON
  estimatedFees?: string;            // Optional: Estimated fees
  description?: string;              // Optional: Payment description
  customerEmail?: string;            // Optional: Customer email
  expiresInMinutes?: number;         // Optional: Expiration time in minutes
  isTest?: boolean;                  // Optional: Test mode flag (inferred from API key if not provided)
  gasSponsored?: boolean;            // Optional: Gas sponsorship preference
}
```

**Response:**
```typescript
{
  id: string;
  status: string;
  checkout_url: string;
  amount: number;
  currency: string;
  merchantWallet: string;
  expiresAt: string;
  createdAt: string;
}
```

#### `retrieve(id: string): Promise<Payment>`

Retrieve a payment by ID.

#### `submitTx(data: ConfirmPaymentRequest): Promise<ConfirmPaymentResponse>`

Submit a transaction hash for a payment.

**Request:**
```typescript
{
  paymentId: string;        // Required
  txHash: string;           // Required: Transaction hash
  payerWallet: string;      // Required: Payer wallet address
  customerEmail?: string;   // Optional
  customerName?: string;    // Optional
  gasSponsored?: boolean;  // Optional
}
```

#### `confirm(data: ConfirmPaymentRequest): Promise<ConfirmPaymentResponse>`

Confirm a payment (legacy endpoint).

#### `fail(data: FailPaymentRequest): Promise<FailPaymentResponse>`

Mark a payment as failed.

**Request:**
```typescript
{
  paymentId: string;  // Required
  reason?: string;    // Optional failure reason
}
```

#### `expire(data: ExpirePaymentRequest): Promise<ExpirePaymentResponse>`

Expire a payment.

**Request:**
```typescript
{
  paymentId: string;  // Required
}
```

## Examples

### Create and Track a Payment

```typescript
import { RailorPay } from "railorpay";

const railorpay = new RailorPay(process.env.ARCPAY_API_KEY!);

// Verify connectivity first
const ping = await railorpay.ping();
if (ping.status !== "ok") {
  throw new Error("Cannot connect to Railor Pay API");
}

// Create payment (simple - recommended)
const payment = await railorpay.payments.create({
  amount: "50.00",
  currency: "USDC",
  description: "Monthly subscription",
  customerEmail: "customer@example.com"
});

console.log(`Payment created: ${payment.id}`);
console.log(`Checkout URL: ${payment.checkout_url}`);

// Redirect customer
window.location.href = payment.checkout_url;

// Later, check payment status
const status = await railorpay.payments.retrieve(payment.id);
console.log(`Payment status: ${status.status}`);
```

### Advanced Payment Creation

For full control over payment parameters:

```typescript
const payment = await railorpay.payments.createAdvanced({
  amount: "50.00",
  merchantWallet: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb",
  currency: "USDC",
  settlementCurrency: "EURC",
  paymentAsset: "USDC_BASE",
  paymentChainId: 8453,
  description: "Monthly subscription",
  customerEmail: "customer@example.com",
  expiresInMinutes: 30,
  isTest: false,
  gasSponsored: true
});
```

### Using Custom Base URL

```typescript
const railorpay = new RailorPay(
  "your-api-key",
  "http://localhost:3000"
);
```

## Error Handling

The SDK throws errors for failed requests:

```typescript
try {
  const payment = await railorpay.payments.create({...});
} catch (error) {
  console.error("Payment creation failed:", error.message);
}
```

## REST API

The SDK is a thin wrapper around the Railor Pay REST API. You can also use the REST API directly if needed. See the [Railor Pay API documentation](https://pay.railor.xyz/docs) for more details.

## Support

- 📚 [Documentation](https://pay.railor.xyz/docs)
- 💬 [Discord Community](https://discord.gg/railorpay)
- 🐛 [Report Issues](https://pay.railor.xyz/#contact)

## License

MIT

## Catalog API (0.5.0)

Apply migrations/20261212_pay_catalog.sql to the Railor Pay database before switching the API. Create one server-only pay_ key under /developers/api-keys. Legacy Arc keys do not authorize this API. Switching modes requires revocation and reissue. Keep RAILOR_PAY_SECRET_KEY private. Enable products:read, products:write and payments:create to use this example.

```js
import RailorPay from "railorpay";
const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);
const item = await pay.products.create({name:"Day pass", price:"100.00", destination:"USDC_BASE"});
const {checkout_url} = await pay.products.checkout(item.id, {quantity:1});
```

```python
import os, railorpay
pay = railorpay.RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"])
item = pay.products.create(name="Day pass", price="100.00", destination="USDC_BASE")
url = pay.products.checkout(item["id"])["checkout_url"]
```

Use products.list(), products.get(id), products.update and products.archive(id). A product defaults to USDC on Arc. Other destinations are USDC_BASE, USDC_SOLANA (requires solanaWallet) and EURC on Arc. Product prices are decimal strings with up to six fractional digits. Checkout snapshots price and quantity. Archiving stops future links. Existing checkout links remain payable until closed or expired. Require payments:read to check a payment before fulfillment. Keys do not authorize payouts or refunds.
