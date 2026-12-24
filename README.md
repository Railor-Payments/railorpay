# Railor Pay

Railor Pay is the stablecoin payment gateway for pay.railor.xyz. It provides hosted checkout, payment links, invoices, payment tracking, and signed webhooks. The platform fee is 0.5% of the payment subtotal. Network fees are paid separately by the wallet.

Formerly ArcPay Systems. The JavaScript and Python SDKs are both named **railorpay**.

## Arc deployments

The standard development configuration uses Arc Testnet (5042002). For mainnet use `npm run build:mainnet` followed by `npm run start:mainnet`. Use `npm run dev:mainnet` for local development on chain 5042. These commands use real funds in live mode. Configure the database, session, admin, WalletConnect and processing wallet settings before launch. Confirm the platform fee address on Arc and apply the payment transfer claims migration. Supply MAINNET_PAYMENT_REGISTRY_ADDRESS and MAINNET_INVOICE_PAYMENT_PROOF_ADDRESS only after deploying the corresponding contracts.

Hosted checkouts settle USDC on Arc, Base or Solana and EURC on Arc. Circle Bridge Kit lets customers fund their own wallets with USDC before paying. Bridging does not pay a checkout. Review the estimate and keep the tab open for wallet requests. Transfer receipts are stored in the current browser.

In Settings, merchants can enable white-label checkout with their saved name and logo, accent color and public support email. Branding is stored by merchant ID in global_config. The hosted domain remains unchanged. This applies to checkout and browser receipts only.

For contact delivery set RESEND_API_KEY, a verified EMAIL_FROM and PAY_CONTACT_EMAIL (defaults to support@railor.xyz).

## 🌟 Features

### Core Payment Features
- ✅ **Full Payment Lifecycle** - Created → Pending → Confirmed/Failed/Expired
- ✅ **ARC Blockchain Integration** - Native support for ARC blockchain transactions
- ✅ **Transaction Verification** - On-chain transaction verification via RPC
- ✅ **Non-Custodial Architecture** - Gateway never holds funds
- ✅ **Wallet Integration** - WalletConnect support for seamless payments

- ✅ **Multi-Currency Support** - USDC, EURC, and other stablecoins
- ✅ **Hosted Checkout** - Share customer payment pages for the configured Arc network

### Merchant Features
- ✅ **Merchant Dashboard** - Comprehensive dashboard for managing payments
- ✅ **API Key Management** - Secure API key generation and management
- ✅ **Payment Links** - Generate shareable payment links
- ✅ **QR Code Payments** - Generate QR codes for easy payments (with premium branding)
- ✅ **CSV Export** - Export payment data for accounting
- ✅ **Treasury Management** - Track and manage treasury balances
- ✅ **Customer Management** - Track and manage customer information
- ✅ **Invoice Management** - Create, send, and track invoices
- ✅ **Payment Analytics** - Detailed analytics and reporting

### Subscription Features
- ✅ **Recurring Billing** - Set up recurring subscriptions with flexible intervals
- ✅ **Subscription Management** - Pause, resume, and cancel subscriptions
- ✅ **Customer Portal** - Self-service portal for subscription management
- ✅ **Subscription Analytics** - Track subscription metrics and revenue
- ✅ **Grace Periods** - Configurable grace periods for failed payments

### Premium Features
- ✅ **Premium Plans** - Premium and Enterprise tier subscriptions
- ✅ **Premium QR Branding** - Custom merchant logo in QR code center
- ✅ **Premium Analytics** - Advanced analytics dashboard
- ✅ **Email Notifications** - Transactional email system (Premium/Enterprise)
- ✅ **Platform Fee Discounts** - Reduced fees for premium merchants
- ✅ **Priority Support** - Enhanced support for premium users

### Email System
- ✅ **Transactional Emails** - Payment confirmations, invoices, subscription updates
- ✅ **Opt-In System** - Granular opt-in controls for all email types
- ✅ **Rate Limiting** - Platform-wide and per-plan email limits
- ✅ **Plan-Based Access** - Free (no emails), Premium (5 recipients), Enterprise (unlimited)
- ✅ **Admin Controls** - Global kill-switch and usage monitoring
- ✅ **Complete Audit Trail** - Full logging of all email attempts

### Advanced Features
- ✅ **Webhook System** - HMAC-signed webhooks with retry logic and event tracking
- ✅ **Refund Management** - Non-custodial refund processing
- ✅ **On-Chain Proof Layer** - Smart contracts for payment receipts
- ✅ **Rate Limiting** - API rate limiting for security
- ✅ **Admin Portal** - Administrative interface for platform management
- ✅ **Platform Fee Management** - Configurable platform fees and splits
- ✅ **Fee & Split Tracking** - Detailed fee and revenue split management
- ✅ **Integration Support** - Third-party integrations and webhooks

### Analytics & Monitoring
- ✅ **Vercel Analytics** - Visitor and page view tracking
- ✅ **Speed Insights** - Performance monitoring
- ✅ **Payment Analytics** - Revenue, volume, and trend analysis
- ✅ **Subscription Metrics** - MRR, churn, and retention tracking

## 🏗️ Tech Stack

### Frontend
- **React 18** with TypeScript
- **Vite** - Build tool and dev server
- **Wouter** - Lightweight routing
- **TanStack React Query** - Server state management
- **shadcn/ui** - UI component library
- **TailwindCSS** - Styling
- **Framer Motion** - Animations
- **React Hook Form + Zod** - Form handling and validation
- **RainbowKit + Wagmi** - Wallet connection
- **Vercel Analytics** - Analytics and monitoring

### Backend
- **Node.js** with Express
- **TypeScript** - Type safety throughout
- **Drizzle ORM** - Database ORM
- **PostgreSQL** - Database (Neon for serverless)
- **Express Sessions** - Session management
- **Passport** - Authentication
- **Resend** - Email delivery service

### Blockchain
- **ARC Blockchain** - Chain ID: 5042002 (testnet) or 5042 (mainnet)
- **Foundry** - Smart contract development
- **OpenZeppelin Contracts** - Secure contract libraries
- **viem** - Ethereum library for TypeScript

### Smart Contracts
- **InvoicePaymentProof.sol** - On-chain payment receipt records

## 🚀 Quick Start

### Prerequisites
- Node.js 22+ and npm
- PostgreSQL database (or Neon account)
- WalletConnect Project ID ([Get one here](https://cloud.walletconnect.com))
- Wallet with ARC Testnet USDC for gas fees
- Resend API Key (optional, for email features)

### Installation

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`. Set the PostgreSQL connection, a session secret, the admin wallet address, and the processing-fee wallet address. Keep private keys and API credentials in your deployment's secret store.
3. For a new local database, apply the Drizzle schema with `npm run db:push`. For an existing database, apply `migrations/add_payment_transfer_claims.sql` after the existing platform-fee migrations. This migration adds the table that prevents a transaction receipt from being reused across payments.
4. Run `npm run dev` and open the URL in `BASE_URL`.

### Railor billing integration

Set the gateway's `BASE_URL` to `https://pay.railor.xyz`. The Railor billing service can use the existing integration through its deployment environment:

| Railor setting | Value |
| --- | --- |
| `ARCPAY_BASE_URL` | `https://pay.railor.xyz` |
| `ARCPAY_API_KEY` | The gateway API key for the billing merchant, matching the checkout network and mode |
| `ARCPAY_WEBHOOK_SECRET` | The signing secret from the gateway webhook subscription |
| `CRYPTO_PAYMENTS` | `enabled` |

Register the existing Railor `/api/webhooks/arcpay` callback in the gateway for `payment.intent.completed`. Railor reads back the payment ID, status, amount, currency, mode, and `railor_checkout` metadata before crediting an account. Railor's production environment requires `BILLING_ALLOW_TEST_MODE=enabled` to display a test gateway. Use it only in an isolated billing test environment.

### Checkout confirmation

Send the customer to the returned `checkout_url` for wallet authorization. A custom wallet checkout first reads the public payment record for `tokenAddress`, `chainId`, `merchantWallet`, and `platformFeeInfo`. Send the exact merchant and processing-fee amounts to the addresses in that quote. Sign the message produced by `checkoutAuthorizationMessage` in `shared/checkoutFee.ts` with the payer's wallet. Submit `paymentId`, `txHash`, `payerWallet`, `payerSignature`, and `platformFeeTxHash` when a fee transfer is required. A 425 response means the RPC has yet to confirm a transfer. Retry submission with the same transaction hashes and signature.

## 📚 Documentation

See the `contracts/README.md` for smart contract deployment instructions.

## 🛣️ API Endpoints

### Payment Endpoints
- `POST /api/payments/create` - Create a new payment
- `GET /api/payments/:id` - Get payment details
- `POST /api/payments/submit-tx` - Submit payment transaction
- `POST /api/payments/confirm` - Confirm payment with transaction hash
- `POST /api/payments/fail` - Mark payment as failed
- `POST /api/payments/expire` - Expire a payment
- `GET /api/payments` - List payments with filtering

### Subscription Endpoints
- `POST /api/subscriptions` - Create a subscription
- `GET /api/subscriptions` - List subscriptions
- `GET /api/subscriptions/:id` - Get subscription details
- `PUT /api/subscriptions/:id` - Update subscription
- `POST /api/subscriptions/:id/pause` - Pause subscription
- `POST /api/subscriptions/:id/resume` - Resume subscription
- `POST /api/subscriptions/:id/cancel` - Cancel subscription

### Invoice Endpoints
- `POST /api/invoices` - Create an invoice
- `GET /api/invoices` - List invoices
- `GET /api/invoices/:id` - Get invoice details
- `PUT /api/invoices/:id` - Update invoice
- `POST /api/invoices/:id/mark-paid` - Mark invoice as paid

### Refund Endpoints
- `POST /api/payments/:id/refund` - Create refund intent
- `POST /api/refunds/:id/complete` - Complete refund with transaction hash
- `GET /api/refunds/:id` - Get refund details
- `GET /api/payments/:id/refunds` - Get all refunds for a payment

### Webhook Endpoints
- `POST /api/webhooks/subscriptions` - Create webhook subscription
- `GET /api/webhooks/subscriptions` - List webhook subscriptions
- `PUT /api/webhooks/subscriptions/:id` - Update webhook subscription
- `DELETE /api/webhooks/subscriptions/:id` - Delete webhook subscription
- `GET /api/webhooks/events` - Get webhook event logs
- `POST /api/webhooks/subscriptions/:id/test` - Send test webhook

### Premium Endpoints
- `GET /api/premium/status` - Get premium status
- `POST /api/premium/subscribe` - Subscribe to premium
- `GET /api/premium/analytics` - Get premium analytics
- `GET /api/premium/usage` - Get premium usage tracking

### Verification Endpoint
- `GET /api/merchant/verification` - Whether the merchant can take live payments

### Proof Endpoints
- `GET /api/payments/:id/proof` - Get payment proof status
- `POST /api/payments/:id/generate-invoice-hash` - Generate invoice hash
- `POST /api/payments/:id/record-proof` - Record payment proof on-chain

## 🔐 Authentication

The API uses API key authentication. Include your API key in requests:

```bash
# Using Authorization header
Authorization: Bearer your_api_key_here

# Or using x-api-key header
x-api-key: your_api_key_here

# Or as query parameter
?apiKey=your_api_key_here
```

## 🏛️ Architecture

### Project Structure
```
├── client/              # React frontend application
│   ├── src/
│   │   ├── components/  # Reusable UI components
│   │   ├── pages/      # Route-level page components
│   │   ├── hooks/      # Custom React hooks
│   │   └── lib/        # Utilities and configurations
│   └── public/         # Static assets
├── server/             # Express backend
│   ├── routes/         # API route handlers
│   ├── services/       # Business logic services
│   ├── middleware/     # Express middleware
│   └── admin/          # Admin portal routes
├── contracts/          # Smart contracts (Solidity)
├── shared/             # Shared code (database schema)
├── script/             # Deployment scripts
└── migrations/         # Database migrations
```

### Key Design Principles
- **Non-Custodial** - Gateway never holds user funds
- **Wallet-Controlled** - All blockchain transactions require wallet signature
- **Service-Oriented** - Clean separation of concerns
- **Type-Safe** - TypeScript throughout
- **Secure** - API key auth, rate limiting, HMAC webhooks
- **Opt-In Email** - Granular email controls with rate limiting
- **Plan-Based Features** - Premium features for premium/enterprise plans

## 🔒 Security Features

- ✅ API key authentication
- ✅ Rate limiting (100 requests/minute per API key)
- ✅ HMAC webhook signatures
- ✅ Input validation (Zod schemas)
- ✅ Non-custodial architecture
- ✅ Private keys never exposed
- ✅ Session-based authentication for dashboard
- ✅ Email rate limiting and abuse prevention
- ✅ Admin kill-switch for email system

## 🧪 Testing

The platform runs in full production mode with real ARC blockchain transactions. Ensure you have:
- Properly configured database
- Deployed smart contracts
- Valid ARC RPC endpoint
- Sufficient testnet/mainnet tokens for gas fees

## 📦 Smart Contracts

### InvoicePaymentProof.sol
Minimal contract for recording payment receipts on-chain. Provides immutable proof of payment.

See `contracts/README.md` for deployment instructions.

## 🚢 Deployment

### Database Setup
1. Create a PostgreSQL database (recommended: [Neon](https://neon.tech))
2. Set `DATABASE_URL` in `.env`
3. Run `npm run db:push` to create tables

### Production Checklist
- [ ] Deploy smart contracts to ARC Testnet/Mainnet
- [ ] Configure production database
- [ ] Set up webhook endpoints
- [ ] Configure rate limiting
- [ ] Set secure `SESSION_SECRET`
- [ ] Enable HTTPS
- [ ] Configure all required environment variables
- [ ] Set up Resend API key for email features (optional)
- [ ] Configure Vercel Analytics (automatic with Vercel deployment)

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Built for the ARC blockchain ecosystem
- Inspired by Stripe and Circle Payments
- Uses OpenZeppelin contracts for secure smart contract development
- Powered by Vercel Analytics for monitoring

## 📞 Support

For issues, questions, or contributions, please open an issue on GitHub.

---

**Built with ❤️ for the ARC ecosystem**

## Merchant sign-in

Run `npm run build` and `npm run preview:full` for the app and API on http://127.0.0.1:5193. A static Vite preview cannot process sign-in. This loopback preview uses the configured PostgreSQL database and mail service but skips admin and fee initialization and background workers. Use a separate development database.

Set SESSION_SECRET, RESEND_API_KEY and a verified EMAIL_FROM. Email codes expire after 10 minutes and work in the requesting browser. Existing password and wallet accounts retain their original login method. Link a receiving wallet from the dashboard for new email accounts.

Set BASE_URL to the public origin. Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET on the server. Register `{BASE_URL}/api/auth/oauth/google/callback` and `{BASE_URL}/api/auth/oauth/github/callback` with the respective providers. Use separate provider apps for local testing. Restart after configuration.

## Mainnet funding and scan to pay

| Network | Live paymentChainId | Test paymentChainId | Settlement |
| --- | --- | --- | --- |
| Arc | 5042 | 5042002 | USDC or EURC |
| Solana | 101 | 103 | USDC |
| Base | 8453 | 84532 | USDC |
| Ethereum | Funding only | Funding only | Unavailable |

Supply paymentChainId in the payment request. Omission selects Arc. Set currency and settlementCurrency to the same asset. For Solana include solanaWallet, the merchant owner address, never a token account. 101 and 103 identify clusters inside Railor Pay. Circle uses domain 5. Solana verifies a single finalized transaction containing an order memo and exact native USDC token balance changes. Base checks the receipt block hash and waits for six L2 confirmations. These confirmations do not guarantee L1 finality. Confirm the EVM merchant and fee wallets are controlled on both networks before enabling live payments.

Set SOLANA_MAINNET_RPC_URL and SOLANA_MAINNET_FEE_WALLET on the server. Use DEVNET instead of MAINNET for tests. Browsers reach Solana through /api/solana, so the RPC URL may contain a provider key. Configure BASE_MAINNET_RPC_URL and BASE_SEPOLIA_RPC_URL for reliable receipt checks. Never put private keys or secret RPC credentials in VITE variables.

For cross-chain orders select the source, connect both wallets as needed, review bridge fees and keep the page open. Circle CCTP requests Fast Transfer from Ethereum, Base and Solana, and Standard from Arc. After a successful bridge, checkout automatically requests payment from the funded wallet. The user must approve the wallet requests. Keep extra gas on the destination network, including USDC on Arc. A resumed bridge requires a separate payment action. Keep SOL for Solana network fees and account rent. Ethereum USDT can use the [optional swap and CCTP contract](contracts/CCTP.md) after deployment. Until configured, checkout links to an external swap. Solana USDT still requires an external swap. Verify the native USDC output and return to checkout. There is no automatic FX, Arc USDT or cross-chain EURC conversion. A completed swap or bridge alone cannot close an order.

Use HTTPS for the public gateway and set BASE_URL to that origin. A checkout QR opens the existing order in a phone browser. A reusable merchant QR starts a new order for each checkout, so it should not be used to track one specific sale. Merchants choose settlement when creating a payment, link or reusable QR. QR destinations are stored by code ID in global_config. Older QR codes default to Arc USDC. Live codes require a verified merchant on mainnet. A phone camera cannot access a developer machine through localhost.

Before releasing live checkout, verify wallet connections and RPC access for all networks, configure the processing wallet and merchant verification, and test mobile scan, interrupted transfers, bridge recovery, and final settlement against the actual deployment. Two browsers can still initiate transfers simultaneously. A status refresh reduces stale attempts but cannot guarantee atomic settlement across wallets. Only fulfill orders after server confirmation.

References: [Circle CCTP domains](https://developers.circle.com/cctp/supported-domains) and [USDC contracts](https://developers.circle.com/stablecoins/usdc-contract-addresses).

## Catalog API and projects (0.6.0)

Apply migrations/20261212_pay_catalog.sql and then migrations/20261224_projects.sql to the Railor Pay database before deploying this code. Both can be run again safely. Create server-only pay_ keys under /developers/api-keys: up to 50 per business, each optionally limited to one project. Legacy Arc keys do not authorize this API. A key is either test or live. Keep RAILOR_PAY_SECRET_KEY private. Enable products:read, products:write and payments:create to use this example.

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

### SDK releases

`railorpay/` is the npm package and `railorpay_py/` the PyPI package, both named `railorpay`. The site also serves the files from `public/sdk/`, and every install command in the product reads `shared/sdk.ts`. To release, raise the version in both packages, then push the tag `sdk-npm-vX.Y.Z` or `sdk-python-vX.Y.Z`. `.github/workflows/sdk-release.yml` lists the one-time setup.
