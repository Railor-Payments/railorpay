# railorpay

Accept USDC and EURC from your server. This is the official Python SDK for [Railor Pay](https://pay.railor.xyz). It needs Python 3.8 or newer.

```bash
pip install railorpay
```

## Sell a product

Create a key under [API access](https://pay.railor.xyz/developers/api-keys) and set it as `RAILOR_PAY_SECRET_KEY` on your server. Start with a test key: it uses test funds only.

```python
import os
from railorpay import RailorPay

pay = RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"])

# Once: create the product and keep its ID.
plan = pay.products.create(name="Pro plan, 1 month", price="29.00")

# For every sale: send the customer to checkout_url.
sale = pay.products.checkout(plan["id"], customerEmail="customer@example.com", idempotencyKey="order-1048")
print(sale["checkout_url"])
```

For a price that changes per order, use `pay.payments.create(amount="42.50", description="Order 1048", idempotency_key="order-1048")`.

Before you deliver, check the payment on your server: `pay.payments.retrieve(sale["id"])["status"] == "confirmed"`.

Never put the key in browser code.

## What a key can do

| Call | What it does | Permission |
| --- | --- | --- |
| `me()` | Business, project, mode and permissions of the key | none |
| `products.create / update / archive` | Manage the catalog | `products:write` |
| `products.list / get` | Read the catalog | `products:read` |
| `products.checkout` | Start a sale of a product | `products:read`, `payments:create` |
| `payments.create` | Start a sale for any amount | `payments:create` |
| `payments.list / retrieve` | Read payments | `payments:read` |
| `payments.fail / expire` | Close an unpaid payment | `payments:manage` |
| `projects.create / update / verify_domain / archive` | Manage projects | `projects:write` |
| `projects.list / get` | Read projects | `projects:read` |
| `webhooks.create / list / remove` | Manage webhooks, with a live key | `webhooks:manage` |

## Several projects in one business

Each project has its own name, look, domain, products and keys.

```python
project = pay.projects.create("Acme CRM", domain="acme.com", color="#1f4fd8")
print(project["verification"]["dns"])  # the TXT record to add
pay.projects.verify_domain(project["id"])  # raises until the record is found

pay.products.create(name="Pro plan", price="29.00", projectId=project["id"])
```

Live checkouts show the project once its domain is verified. A key made for one project fills in the project by itself and cannot reach anything else.

## Errors

A failed request raises `RailorPayError` with the status and the server's message. Retrying with the same idempotency key never creates a second payment.

## More

- [Documentation](https://pay.railor.xyz/docs), including [webhook signatures](https://pay.railor.xyz/docs#verify-webhook)
- [Report a problem](https://github.com/Railor-Payments/railorpay/issues)

MIT license. The package used to be called `arcpaykit`.
