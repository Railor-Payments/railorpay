# ArcPay Project Context Transfer

## 1. Product Overview
- **What ArcPay does**
  - ArcPay is a non-custodial crypto payment gateway focused on stablecoin checkout flows on ARC-compatible chains, with merchant dashboarding, API-key based developer integration, invoicing/subscriptions, and webhook/event plumbing.
  - The codebase implements both dashboard/session experiences and API/SDK-driven merchant payment flows.
- **Core product thesis**
  - Provide Stripe-like developer ergonomics for stablecoin payments without custody of user funds.
  - Treat on-chain transfer as source-of-truth settlement signal, then layer merchant operations (invoices, subscriptions, analytics, premium, notifications, webhooks) around it.
- **Primary user types**
  - Merchant operators (dashboard users).
  - Merchant developers (API key + SDK users).
  - End customers paying from wallet in checkout/subscription authorization UI.
  - Admin operators (global config, blocklist, audit, invite control, support ops).
- **Current product maturity (prototype / beta / production-like)**
  - **Beta / production-like in architecture intent**, but still **prototype-grade in multiple controls** (secret handling, partial route implementations, observability gaps, and mixed trust boundaries).
  - Not at Stripe-grade production maturity.

## 2. Tech Stack
- **Frontend framework**
  - React 18 + TypeScript + Vite (`client/src`, `vite.config.ts`).
  - Routing via Wouter (`client/src/App.tsx`).
  - State/data fetch via TanStack Query (`client/src/lib/queryClient.ts`).
  - UI via Tailwind + shadcn/ui + Framer Motion (`tailwind.config.ts`, `components.json`, `client/src/components`).
- **Backend framework**
  - Node.js + Express + TypeScript (`server/index.ts`, `server/routes.ts`).
- **Database**
  - PostgreSQL (Neon usage pattern), Drizzle ORM (`shared/schema.ts`, `server/storage.ts`, `drizzle.config.ts`).
- **Auth**
  - Session auth (`express-session`, `connect-pg-simple`) for dashboard routes.
  - Passport integration in dependency graph.
  - Wallet signature login using `viem` (`/api/auth/wallet-login` in `server/routes.ts`).
  - API key auth middleware for programmatic endpoints (`server/middleware/auth.ts`, route-level usage).
- **Blockchain libraries**
  - `viem`, `wagmi`, RainbowKit (frontend+backend chain interactions).
  - Foundry + OpenZeppelin for contracts (`foundry.toml`, `src/*.sol`, `contracts/README.md`).
- **Wallet integrations**
  - RainbowKit + Wagmi in frontend (`client/src/components/LazyRainbowKitProvider.tsx`, checkout flow in `client/src/pages/Checkout.tsx`).
- **Payment/stablecoin infrastructure**
  - Stablecoin flows for USDC/EURC/USYC logic paths.
  - Circle/CCTP-related bridging/estimate services (`server/services/bridgeService.ts`, `server/routes/bridge.ts`).
  - Fee ledger/settlement route models and services (`shared/schema.ts`, `server/routes/settlement.ts`, `server/services/paymentService.ts`).
- **SDKs**
  - JS/TS SDK: `railorpay`.
  - Python SDK: `railorpay_py`.
- **Deployment stack**
  - Vercel-oriented deployment config (`vercel.json`), Vite client build + Express runtime bundling.
  - Serverless-compatible patterns present; some long-running concerns remain.
- **Third party services/APIs**
  - Resend (email).
  - Vercel Analytics/Speed Insights (frontend).
  - Vercel Blob (file/object storage paths in server storage flows).
  - Google Generative AI dependency present.

## 3. Repository Structure
```text
.
├── client/
├── server/
├── shared/
├── railorpay/
├── railorpay_py/
├── src/                  # Solidity contracts (current contract source)
├── contracts/            # Contract docs / deployment context
├── migrations/
├── scripts/
├── api/
├── public/
└── lib/
```

- **`client/`**
  - **Purpose:** React dashboard + checkout UI.
  - **Key files:** `client/src/App.tsx`, `client/src/main.tsx`, `client/src/pages/Checkout.tsx`, `client/src/pages/Dashboard.tsx`, `client/src/hooks/useAuth.ts`.
  - **Important flows:** wallet connect, checkout submit-tx lifecycle, dashboard analytics fetch/render, auth-gated navigation.
- **`server/`**
  - **Purpose:** API surface, auth/session handling, payment orchestration, webhooks, admin features.
  - **Key files:** `server/index.ts`, `server/routes.ts`, `server/storage.ts`, `server/services/paymentService.ts`, `server/routes/payments.ts`, `server/routes/subscriptions.ts`, `server/routes/settlement.ts`, `server/routes/invites.ts`, `server/routes/apiKeys.ts`.
  - **Important flows:** payment create/confirm/fail/expire, transaction verification updates, settlement route creation, invite/referral lifecycle, premium updates, webhook dispatch.
- **`shared/`**
  - **Purpose:** canonical data schema/types shared across backend/front-end boundaries.
  - **Key files:** `shared/schema.ts`.
  - **Important flows:** data model definition, enums, relations used by storage/service logic.
- **`railorpay/`**
  - **Purpose:** JS/TS developer SDK.
  - **Key files:** `railorpay/src/index.ts`, `railorpay/src/client.ts`, `railorpay/README.md`.
  - **Important flows:** authenticated API calls for payment lifecycle operations.
- **`railorpay_py/`**
  - **Purpose:** Python SDK parity for merchant backend integrations.
  - **Key files:** `railorpay_py/railorpay/client.py`, `railorpay_py/railorpay/payments.py`, `railorpay_py/README.md`.
  - **Important flows:** same payment API lifecycle from Python services/scripts.
- **`src/` + `contracts/`**
  - **Purpose:** on-chain proof/SBT contract source and contract operational documentation.
  - **Key files:** `src/InvoicePaymentProof.sol`, `src/MerchantBadge.sol`, `contracts/README.md`.
  - **Important flows:** payment proof recording and merchant badge minting.
- **`migrations/`**
  - **Purpose:** schema migration history for PostgreSQL/Drizzle.
  - **Important flows:** stateful DB evolution.
- **`scripts/`**
  - **Purpose:** operational scripts (migration runs, utility tasks).
  - **Important flows:** infra/bootstrap and maintenance execution.

## 4. System Architecture
- **Checkout flow**
  1. Merchant/server creates payment via API (`POST /api/payments/create`).
  2. Checkout page loads payment state (`client/src/pages/Checkout.tsx`).
  3. Customer connects wallet and signs/sends on-chain transfer (ERC20).
  4. Frontend submits tx hash to backend (`POST /api/payments/submit-tx`).
  5. Backend marks pending and eventually confirms/settles via verification path.

- **Payment intent lifecycle**
  - Created (`paymentService.createPayment`) -> pending (`submit-tx`) -> confirmed/failed/expired (`confirmPayment`, `failPayment`, `expirePayment`).
  - Confirm path performs fee accounting, updates treasury/ledger entries, may generate invoice, emit webhooks, and trigger on-chain proof recording logic.

- **Transaction verification flow**
  - Verification logic is centered in `server/services/paymentService.ts` (plus chain utility calls).
  - Confirmation updates status and immutable-ish references (`txHash`, timestamps, ledger side effects).
  - There are both direct confirm endpoints and frontend tx submission entrypoint; trust boundary is split and should be hardened.

- **Merchant settlement flow**
  - Settlement route entities are created/read/updated under `server/routes/settlement.ts`.
  - Bridge estimation/route validation handled by `server/services/bridgeService.ts` and `server/routes/bridge.ts`.
  - Supports route metadata (status, bridge tx hashes, target chain/currency) but some operational history paths are skeletal.

- **Dashboard data flow**
  - React Query fetches backend API resources (payments, fee earnings, summaries).
  - Dashboard aggregates metrics client-side for KPI/charts (`client/src/pages/Dashboard.tsx`).
  - Session auth and route guards mediated by `useAuth`.

- **Invite/onboarding flow**
  - Invite validation endpoint (`/api/invites/validate`) plus generation/quota endpoints for users.
  - Wallet-login can consume invite code and trigger premium bonus behavior (`server/routes.ts`, invite + premium services).

- **SBT / on-chain proof flow (implemented)**
  - `MerchantBadge.sol` provides non-transferable merchant badge minting.
  - `InvoicePaymentProof.sol` records payment proof data on-chain (owner-gated write functions).
  - Backend payment confirmation path can trigger proof recording integration.

```text
                 +----------------------+
                 |   Merchant Backend   |
                 | (API/SDK Integration)|
                 +----------+-----------+
                            |
                            | create payment / retrieve
                            v
+--------------+   HTTPS   +---------------------+   DB I/O   +------------------+
| Checkout UI  +----------->  Express API Server +-----------> | Postgres/Drizzle |
| (React/Wagmi)|<-----------+ (routes + services)|<-----------+ (shared schema)   |
+------+-------+  status    +----+-----------+---+            +------------------+
       |                         |           |
       | wallet tx               | webhook   | contract calls
       v                         v           v
+---------------+          +-------------+  +-----------------------+
| ARC-compatible|          | Merchant /  |  | Smart Contracts       |
| blockchain    |          | Admin systems| | (SBT + Proof)         |
+---------------+          +-------------+  +-----------------------+
                                   |
                                   v
                            +-------------+
                            | Email/3rd   |
                            | services    |
                            +-------------+
```

## 5. Data Models
Source of truth: `shared/schema.ts` + storage access patterns in `server/storage.ts`.

- **User**
  - Identity/account record for session + wallet login.
  - Linked to merchant profile/role context and invite usage trails.
- **Merchant**
  - Merchant business entity used for payment ownership, API keys, profile, status/verification, and premium state.
- **PaymentIntent / Payment**
  - Core payment object (amount, currency, status, merchant, metadata, tx hash references, timestamps).
  - Drives checkout state, ledger writes, invoices, webhooks, and proof triggers.
- **Transaction**
  - On-chain tx data is attached to payment lifecycle (tx hash/state transitions); explicit transaction tracking exists through payment + settlement artifacts rather than a fully isolated transaction engine.
- **Subscription**
  - Recurring mandate + status model with pause/resume/cancel and invoice generation behavior.
- **Invoice**
  - Linked to payments/subscriptions; status and lifecycle enums track issuance and settlement outcome.
- **Wallet**
  - Merchant and user wallet addresses appear across auth, payment destination, settlement, and business wallet models.
- **InviteCode**
  - Generated/validated codes with quotas, usage counts, and referral bonus linkage.
- **Other significant entities**
  - API keys, webhook endpoints/subscriptions, refunds, treasury balances, merchant badges, payment proofs, business name change requests, admin users, admin audit logs, global config, notifications, blocklist.

- **Relationship highlights**
  - Merchant -> many Payments, Invoices, Subscriptions, APIKeys, Webhooks.
  - Payment -> optional Invoice + Settlement route + Proof record.
  - User/merchant onboarding can be linked to InviteCode usage.
  - Admin entities cross-cut global/moderation configuration and operational logs.

## 6. API / Route Inventory
Primary registration: `server/routes.ts` + route modules under `server/routes/`.

- **auth**
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/wallet-login`, `POST /api/auth/logout`, `GET /api/auth/me`.
  - Powers dashboard login/session and wallet-based onboarding.
- **payments**
  - `POST /api/payments/create`, `GET /api/payments/:id`, `POST /api/payments/submit-tx`, `POST /api/payments/confirm`, `POST /api/payments/fail`, `POST /api/payments/expire`.
  - Powers checkout and payment state transitions.
- **merchant**
  - Merchant profile/summaries and developer operations (API keys, fee/premium endpoints, dashboard reads).
  - `POST /api/developers/api-keys/create`, `GET /api/developers/api-keys`, rotate/delete/rename/reveal routes.
- **admin**
  - Admin routes are mounted in `server/routes.ts` modules for merchants, requests, notifications, config, blocklist, audit-style workflows.
  - Powers support/ops moderation and platform controls.
- **webhooks**
  - Webhook endpoint/subscription management routes + event dispatch on payment/subscription actions.
  - HMAC-style signature support exists, but end-to-end hardening depth is mixed by module.
- **sdk-facing**
  - Same payment/dev endpoints consumed by `railorpay` and `railorpay_py`.
  - SDK maps cleanly to create/retrieve/submit/confirm/fail/expire payment APIs.

## 7. Frontend Architecture
- **Routing structure**
  - Wouter-based route table in `client/src/App.tsx`, with lazy-loaded pages and protected wrappers (`ProtectedRoute`, `WalletRoute`).
- **Main pages**
  - `Checkout.tsx`, `Dashboard.tsx`, `Login.tsx`, invite/onboarding and developer/admin-oriented screens in `client/src/pages`.
- **Dashboard modules**
  - KPI metrics, payment analytics, charts, map visualizations, test/live indicators, business/premium nudges.
- **Checkout UI flow**
  - Load payment -> validate merchant/payment status -> connect wallet -> chain/token checks -> write contract tx -> submit tx hash -> poll/render state transitions.
- **Component organization**
  - UI primitives in `client/src/components/ui`, page-level composites in `client/src/components`, feature pages in `client/src/pages`.
- **State management**
  - Server state via TanStack Query.
  - Local UI state via React hooks.
  - Auth state via `useAuth` with route-aware behavior.

## 8. Blockchain / Payment Logic
- **How transactions are initiated**
  - Initiated client-side in checkout using wallet-connected chain operations (ERC20 transfer/write contract path).
- **Signature flow**
  - Wallet-signature-based auth login in backend (`/api/auth/wallet-login` + `viem` verification).
  - Subscription authorization path uses customer signature/authorization route.
- **Verification logic**
  - Backend confirmation service validates and finalizes payment, then performs accounting + side effects.
  - Current implementation mixes trusted API transitions and tx-submission paths; stronger canonical verifier path is needed.
- **Settlement tracking**
  - Settlement route records include target chain/currency route metadata and status updates.
  - Bridge service estimates and route validation available; execution support depends on mode/path.
- **Chain dependencies**
  - ARC chain IDs and stablecoin-specific routing assumptions are embedded across backend services and frontend checkout.
- **Where blockchain abstractions live**
  - Frontend tx execution: `client/src/pages/Checkout.tsx`.
  - Backend verification/flows: `server/services/paymentService.ts`, `server/services/bridgeService.ts`.
  - Contracts: `src/InvoicePaymentProof.sol`, `src/MerchantBadge.sol`.

## 9. SDK / Developer Experience
- **Structure**
  - JS: class-based client + payment service wrappers (`railorpay/src/client.ts`, `railorpay/src/index.ts`).
  - Python: analogous `RailorPayClient` + `Payments` API (`railorpay_py/railorpay/client.py`, `payments.py`).
- **Exposed functions**
  - Create/basic-advanced payment, retrieve payment, submit tx, confirm, fail, expire, ping.
- **Current developer workflow**
  1. Generate API keys from dashboard/developer route.
  2. Initialize SDK with base URL + secret key.
  3. Create payment intent from merchant backend.
  4. Redirect customer to checkout URL.
  5. Observe status via retrieve/webhook.
- **Gaps or rough edges**
  - SDK surface is payment-focused; broader admin/subscription/settlement APIs are not consistently modeled.
  - Typed error taxonomy and idempotency guarantees are limited.
  - Docs are useful but optimistic vs operational hardening level.

## 10. Current Feature Status
| Implemented | Partially Implemented | Not Implemented / Planned |
|---|---|---|
| Payment create/retrieve + checkout tx submit flow | Bridge history/reporting appears skeletal (`/api/bridge/history` minimal behavior) | Full production-grade reconciliation engine (multi-ledger with dispute tooling) |
| Wallet-based login + session auth | Some settlement/bridge paths rely on mixed execution modes | Strong PCI/regulated-style controls expected in Stripe-like infra |
| API key create/list/rotate/delete endpoints | Secret reveal handling is MVP-grade in API key module | Full SRE/observability stack (SLOs, tracing, robust alerting) |
| Subscriptions (create/pause/resume/cancel/authorize) | Premium + referrals integrated but cross-module coupling is high | Complete fraud/risk engine with policy orchestration |
| Smart contracts for SBT and payment proof | Contract interaction authorization model is owner-centric and operationally brittle | Mature multi-region failover and queue-based event backbone |
| Dashboard analytics and merchant views | Webhook reliability/retry/delivery observability depth unclear by code | Strictly versioned public API lifecycle with compatibility governance |

## 11. Known Technical Debt
- **Brittle areas**
  - Payment confirmation side effects are dense (fees, invoices, webhooks, proof writes, premium updates) in single orchestration paths.
- **Duplicated logic**
  - Similar validation/transition patterns repeated across routes/services, increasing drift risk.
- **Architectural risks**
  - Mixed trust boundaries between client-submitted tx state and backend confirmation APIs.
  - Tight coupling between business features (premium/referral/email) and payment core.
- **Scaling concerns**
  - Synchronous side-effect chains likely to hurt throughput and recovery under spikes.
  - Limited event-queue decoupling for downstream processing.
- **Security concerns**
  - API key secret reveal pattern appears unsafe/MVP-like in current implementation.
  - Inconsistent hardening depth across modules and admin surfaces.
- **Missing monitoring**
  - No evidence of comprehensive distributed tracing, dead-letter handling, delivery SLO dashboards, or robust incident hooks.
- **Prototype-grade signals**
  - Route stubs/empty-history responses.
  - Contract ownership assumptions not yet operationally decentralized.

## 12. Biggest Engineering Risks
1. **Payment finality correctness risk** from mixed confirmation pathways and trust assumptions.
2. **Secret/key management risk** due to API key reveal/storage design maturity.
3. **Operational coupling risk** where one payment transition triggers many side effects synchronously.
4. **Observability and incident response risk** due to limited production telemetry depth.
5. **Contract ops/governance risk** from owner-gated proof/badge writes without mature key management/process.

## 13. Recommended Improvements
- **P0 urgent**
  - Rework payment finalization into a single canonical verifier pipeline (idempotent, replay-safe, queue-backed side effects).
  - Fix API key secret storage/reveal model (hashed-at-rest where possible, one-time display patterns, strict audit).
  - Add hardened webhook delivery pipeline (signed payloads, retries, dead-letter queue, delivery metrics).
- **P1 important**
  - Separate payment core domain from premium/referral/email side effects via event bus.
  - Add explicit reconciliation jobs for payment/ledger/settlement consistency.
  - Introduce strict API versioning and schema contracts for SDK consumers.
- **P2 later**
  - Expand SDK coverage beyond payment lifecycle.
  - Improve admin domain isolation and permission model granularity.
  - Add richer BI/reporting and operator tooling for settlement exceptions.

## 14. Current Readiness Assessment
- **Prototype readiness**
  - Strong: core flow is buildable, testable, and demonstrates end-to-end stablecoin checkout logic.
- **Beta readiness**
  - Moderate: usable for controlled merchants with operational supervision and constrained risk.
- **Production readiness**
  - Limited: not yet at high-assurance payment-infrastructure standards.
- **Missing to become Stripe-like infra**
  - Deterministic reconciliation + accounting guarantees.
  - Mature secrets/compliance/security posture.
  - Queue-first event architecture with fault isolation.
  - Robust observability/SLO + incident automation.
  - Strong API lifecycle/versioning and backward compatibility governance.

## 15. File/Module Map For Future Debugging
- **payments**
  - `server/routes/payments.ts`
  - `server/services/paymentService.ts`
  - `shared/schema.ts`
  - `server/storage.ts`
- **auth**
  - `server/routes.ts` (auth endpoints)
  - `server/middleware/auth.ts`
  - `client/src/hooks/useAuth.ts`
  - `client/src/pages/Login.tsx`
- **checkout**
  - `client/src/pages/Checkout.tsx`
  - `client/src/App.tsx`
  - `server/routes/payments.ts`
- **settlements**
  - `server/routes/settlement.ts`
  - `server/routes/bridge.ts`
  - `server/services/bridgeService.ts`
  - `shared/schema.ts`
- **dashboard**
  - `client/src/pages/Dashboard.tsx`
  - `server/routes.ts` (summary/profile routes)
  - supporting dashboard pages/components in `client/src/pages` + `client/src/components`
- **webhooks**
  - webhook route modules mounted from `server/routes.ts`
  - webhook-related service/storage methods in `server/storage.ts` and service modules

## 16. Context For External Technical Advisor
ArcPay is a non-custodial stablecoin payment gateway project with a React checkout/dashboard frontend, Express/TypeScript backend, Drizzle/Postgres data model, and ARC-focused chain flows. The core implemented product path is: merchant creates payment intent -> customer pays on-chain from wallet -> backend confirms and updates payment state -> downstream actions (ledger updates, invoice creation, webhooks, proof/badge side effects) execute. The repository includes two SDKs (`railorpay` JS/TS and `railorpay_py` Python), contract source for a merchant soulbound badge and invoice payment proof, and broad route coverage for payments/subscriptions/invites/settlements/admin operations.

Architecturally, the system is ambitious and close to beta shape, but several production-critical concerns are still prototype-grade: key/secret handling, coupling of payment core with many synchronous side effects, partial/stubbed operational endpoints, and limited observability/reliability scaffolding. This means it is suitable for controlled rollout and iterative hardening, not yet Stripe-level reliability/compliance posture.

If advising next steps, prioritize canonical payment finalization, reconciliation correctness, queue-based event decoupling, hardened webhook/secrets controls, and production telemetry/incident readiness. Those changes will materially reduce risk and unlock safe scale.
