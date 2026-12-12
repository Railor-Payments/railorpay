# railorpay

Official RailorPay Python SDK for accepting stablecoin payments.


[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python 3.7+](https://img.shields.io/badge/python-3.7+-blue.svg)](https://www.python.org/downloads/)

## Installation

```bash
pip install ./railorpay-0.5.0-py3-none-any.whl
```

## Quick Start

Connect a receiving wallet and set RAILOR_PAY_SECRET_KEY on your server. Start with a test key. Set RAILOR_PAY_BASE_URL to use a local gateway.

```python
import railorpay
url = railorpay.checkout("100.00")
print(url)
```

Share the returned URL. The default currency is USDC. Pass `"EURC"` as the second argument for euros. Confirm payment through the API before fulfilling the order.

## Full client

```python
from railorpay import RailorPay

# Initialize the client
railorpay = RailorPay("your-api-key")

# Verify API connectivity
ping = railorpay.ping()
print(ping["status"])  # "ok"

# Create a payment (happy path - recommended)
payment = railorpay.payments.create(
    amount="100.00",
    currency="USDC",
    description="Payment for order #123",
    customer_email="customer@example.com"
)

# Redirect customer to checkout
print(payment["checkout_url"])  # https://pay.railor.xyz/checkout/pay_...

# That's it! RailorPay handles:
# - Merchant wallet (uses your default)
# - Test/live mode (inferred from API key)
# - Payment chain (inferred automatically)
# - Settlement currency (defaults to USDC)
```

**No need to configure:**
- ❌ Merchant wallet (uses your default)
- ❌ Test/live mode (inferred from the saved pay_ key mode)
- ❌ Payment chain ID (inferred automatically)
- ❌ Settlement currency (defaults to USDC)

For advanced use cases, see `payments.create_advanced()` below.

## API Reference

### RailorPay

Main SDK class.

#### Constructor

```python
RailorPay(api_key: str, base_url: str = "https://pay.railor.xyz")
```

- `api_key`: Your Railor Pay API key
- `base_url`: Optional base URL (defaults to `https://pay.railor.xyz`)

### ping()

Verify API connectivity.

```python
result = railorpay.ping()
# {"status": "ok", "timestamp": "2024-01-02T10:00:00.000Z"}
```

### Payments

#### `create(...) -> dict`

Create a new payment (happy path - recommended for most users).

**Most users should use this method.** It only requires essential fields. All advanced fields are inferred automatically.

**Parameters:**
- `amount` (str, required): Payment amount (e.g., "100.00")
- `currency` (str, optional): Payment currency (default: "USDC")
- `description` (str, optional): Payment description
- `customer_email` (str, optional): Customer email address

**Example:**
```python
payment = railorpay.payments.create(
    amount="100.00",
    currency="USDC",
    description="Order #123",
    customer_email="customer@example.com"
)
```

#### `create_advanced(...) -> dict`

Create a new payment with full control (advanced users only).

**Most users should use `payments.create()` instead.** This method allows full control over all payment parameters.

**Parameters:**
- `amount` (str, required): Payment amount (e.g., "100.00")
- `merchant_wallet` (str, optional): Merchant wallet address (uses default if not provided)
- `currency` (str, optional): Payment currency (default: "USDC")
- `settlement_currency` (str, optional): Settlement currency ("USDC" or "EURC")
- `payment_asset` (str, optional): Specific asset identifier
- `payment_chain_id` (int, optional): Chain ID for payment
- `conversion_path` (str, optional): Conversion path JSON string
- `estimated_fees` (str, optional): Estimated fees
- `description` (str, optional): Payment description
- `customer_email` (str, optional): Customer email address
- `expires_in_minutes` (int, optional): Expiration time in minutes
- `is_test` (bool, optional): Test mode flag (inferred from API key if not provided)
- `gas_sponsored` (bool, optional): Gas sponsorship preference

**Returns:**
```python
{
    "id": "pay_...",
    "status": "pending",
    "checkout_url": "https://pay.railor.xyz/checkout/pay_...",
    "amount": 100.00,
    "currency": "USDC",
    "merchantWallet": "0x...",
    "expiresAt": "2024-...",
    "createdAt": "2024-..."
}
```

#### `retrieve(payment_id: str) -> dict`

Retrieve a payment by ID.

#### `submit_tx(...) -> dict`

Submit a transaction hash for a payment.

**Parameters:**
- `payment_id` (str, required): Payment ID
- `tx_hash` (str, required): Transaction hash
- `payer_wallet` (str, required): Payer wallet address
- `customer_email` (str, optional): Customer email
- `customer_name` (str, optional): Customer name
- `gas_sponsored` (bool, optional): Gas sponsorship preference

#### `confirm(...) -> dict`

Confirm a payment (legacy endpoint).

#### `fail(payment_id: str, reason: str = None) -> dict`

Mark a payment as failed.

#### `expire(payment_id: str) -> dict`

Expire a payment.

## Examples

### Create and Track a Payment

```python
from railorpay import RailorPay
import os

# Initialize with API key from environment
railorpay = RailorPay(os.getenv("ARCPAY_API_KEY"))

# Verify connectivity first
ping = railorpay.ping()
if ping["status"] != "ok":
    raise Exception("Cannot connect to Railor Pay API")

# Create payment (simple - recommended)
payment = railorpay.payments.create(
    amount="50.00",
    currency="USDC",
    description="Monthly subscription",
    customer_email="customer@example.com"
)

print(f"Payment created: {payment['id']}")
print(f"Checkout URL: {payment['checkout_url']}")

# Redirect customer (in your web framework)
# return redirect(payment['checkout_url'])

# Later, check payment status
status = railorpay.payments.retrieve(payment["id"])
print(f"Payment status: {status['status']}")
```

### Advanced Payment Creation

For full control over payment parameters:

```python
payment = railorpay.payments.create_advanced(
    amount="50.00",
    merchant_wallet="0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb",
    currency="USDC",
    settlement_currency="EURC",
    payment_asset="USDC_BASE",
    payment_chain_id=8453,
    description="Monthly subscription",
    customer_email="customer@example.com",
    expires_in_minutes=30,
    is_test=False,
    gas_sponsored=True
)
```

### Using Custom Base URL

```python
railorpay = RailorPay(
    "your-api-key",
    base_url="http://localhost:3000"
)
```

### Error Handling

The SDK raises `RailorPayError` for failed requests:

```python
from railorpay import RailorPay, RailorPayError

try:
    payment = railorpay.payments.create(...)
except RailorPayError as e:
    print(f"Payment creation failed: {e}")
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
