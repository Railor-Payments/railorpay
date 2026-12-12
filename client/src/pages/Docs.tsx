import { quickstart } from "@/lib/quickstart";
import { useState, useEffect, useRef } from "react";
import { DocsHeader, DocsHome } from "@/components/DocsHome";
import { Footer } from "@/components/Footer";
import { ArcAskBar } from "@/components/ArcAskBar";
import { Badge } from "@/components/ui/badge";
import {
  Check, Copy, Code2, Webhook, CreditCard,
  BookOpen, Search,
  FileText, ChevronDown, ChevronRight,
  AlertCircle, HelpCircle, ArrowRight, Wrench,
  Package, ShoppingCart, RefreshCcw, BarChart3,
  Users, Percent, Receipt, Shield, Wallet, Settings,
  History
} from "lucide-react";
import "./docs.css";

// API Endpoints Data Structure
interface ApiEndpoint {
  id: string;
  title: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  description: string;
  tags?: string[];
  parameters?: Array<{
    name: string;
    type: string;
    location: "query" | "body" | "path" | "header";
    required: boolean;
    description: string;
  }>;
  codeExample: {
    javascript: string;
    python?: string;
    curl?: string;
  };
  response: {
    status: number;
    body: any;
  };
}

interface ApiGroup {
  id: string;
  title: string;
  icon: any;
  endpoints: ApiEndpoint[];
}

const apiGroups: ApiGroup[] = [
  {
    id: "payments",
    title: "Payments",
    icon: CreditCard,
    endpoints: [
      {
        id: "create-payment",
        title: "Create Payment",
        method: "POST",
        path: "/api/payments/create",
        description: "Create a new payment intent. Returns a payment object with a checkout URL.",
        tags: [],
        parameters: [
          {
            name: "amount",
            type: "string",
            location: "body",
            required: true,
            description: "Payment amount (e.g., '100.00')"
          },
          {
            name: "currency",
            type: "string",
            location: "body",
            required: false,
            description: "Currency code (default: 'USDC')"
          },
          {
            name: "merchantWallet",
            type: "string",
            location: "body",
            required: false,
            description: "Merchant wallet address (0x...)"
          },
          {
            name: "description",
            type: "string",
            location: "body",
            required: false,
            description: "Payment description"
          },
          {
            name: "customerEmail",
            type: "string",
            location: "body",
            required: false,
            description: "Customer email address"
          },
          {
            name: "expiresInMinutes",
            type: "integer",
            location: "body",
            required: false,
            description: "Payment expiration time in minutes"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const payment = await pay.payments.create({
  amount: "99.00",
  currency: "USDC",
  merchantWallet: "0x...",
  description: "Premium subscription",
  customerEmail: "customer@example.com"
});

console.log(payment.checkout_url);`,
          python: `from railorpay import RailorPay

pay = RailorPay(api_key=os.getenv("RAILOR_PAY_SECRET_KEY"))

payment = pay.payments.create(
    amount="99.00",
    currency="USDC",
    merchant_wallet="0x...",
    description="Premium subscription",
    customer_email="customer@example.com"
)

print(payment.checkout_url)`,
          curl: `curl -X POST https://pay.railor.xyz/api/payments/create \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": "99.00",
    "currency": "USDC",
    "description": "Premium subscription",
    "customerEmail": "customer@example.com"
  }'`
        },
        response: {
          status: 200,
          body: {
            id: "pay_abc123",
            status: "pending",
            checkout_url: "https://pay.railor.xyz/checkout/pay_abc123",
            amount: 99.0,
            currency: "USDC",
            merchantWallet: "0x...",
            expiresAt: "2024-01-15T10:30:00Z",
            createdAt: "2024-01-15T10:00:00Z"
          }
        }
      },
      {
        id: "list-payments",
        title: "List Payments",
        method: "GET",
        path: "/api/payments",
        description: "Get a list of all payments associated with your account.",
        tags: [],
        parameters: [
          {
            name: "created_at_gte",
            type: "string<date-time>",
            location: "query",
            required: false,
            description: "Get events after this created time"
          },
          {
            name: "created_at_lte",
            type: "string<date-time>",
            location: "query",
            required: false,
            description: "Get events created before this time"
          },
          {
            name: "page_size",
            type: "integer<int32>",
            location: "query",
            required: false,
            description: "Page size default is 10 max is 100. Required range: x >= 0"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

// Automatically fetches more pages as needed
for await (const payment of pay.payments.list()) {
  console.log(payment.id, payment.status);
}`,
          python: `from railorpay import RailorPay

pay = RailorPay(api_key=os.getenv("RAILOR_PAY_SECRET_KEY"))

# Automatically fetches more pages as needed
for payment in pay.payments.list():
    print(payment.id, payment.status)`
        },
        response: {
          status: 200,
          body: {
            items: [
              {
                id: "pay_abc123",
                status: "finalized",
                amount: 99.0,
                currency: "USDC",
                createdAt: "2024-01-15T10:00:00Z",
                customer: {
                  email: "customer@example.com",
                  name: "John Doe"
                }
              }
            ],
            has_more: false
          }
        }
      },
      {
        id: "get-payment",
        title: "Get Payment",
        method: "GET",
        path: "/api/payments/:id",
        description: "Retrieve details of a specific payment by ID.",
        tags: [],
        parameters: [
          {
            name: "id",
            type: "string",
            location: "path",
            required: true,
            description: "Payment ID"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const payment = await pay.payments.retrieve('pay_abc123');
console.log(payment);`
        },
        response: {
          status: 200,
          body: {
            id: "pay_abc123",
            status: "finalized",
            amount: 99.0,
            currency: "USDC",
            checkout_url: "https://pay.railor.xyz/checkout/pay_abc123",
            createdAt: "2024-01-15T10:00:00Z",
            finalizedAt: "2024-01-15T10:05:00Z",
            txHash: "0x...",
            explorerLink: "https://explorer.arc.network/tx/0x..."
          }
        }
      },
      {
        id: "submit-payment-tx",
        title: "Confirm a wallet payment",
        method: "POST",
        path: "/api/payments/submit-tx",
        description: "Submit verified wallet transfers and the payer’s signed checkout authorization. Hosted checkout does this for you. A 425 response means you should retry with the same hashes.",
        tags: [],
        parameters: [
          { name: "paymentId", type: "string", location: "body", required: true, description: "Gateway payment ID" },
          { name: "txHash", type: "string", location: "body", required: true, description: "Merchant transfer hash" },
          { name: "platformFeeTxHash", type: "string", location: "body", required: false, description: "Processing-fee transfer hash. Required when the fee is greater than zero." },
          { name: "payerWallet", type: "string", location: "body", required: true, description: "Wallet that sent the transfers" },
          { name: "payerSignature", type: "string", location: "body", required: true, description: "Wallet signature over the checkout authorization message" },
        ],
        codeExample: {
          javascript: `// Sign the checkout authorization with the payer wallet before submitting.
const response = await fetch("/api/payments/submit-tx", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    paymentId, txHash, platformFeeTxHash, payerWallet, payerSignature,
  }),
});
const result = await response.json();`
        },
        response: {
          status: 200,
          body: { success: true, payment: { id: "payment-id", status: "confirmed", txHash: "0x…" } },
        },
      }
    ]
  },
  {
    id: "subscriptions",
    title: "Subscriptions",
    icon: CreditCard,
    endpoints: [
      {
        id: "create-subscription",
        title: "Create Subscription",
        method: "POST",
        path: "/api/subscriptions",
        description: "Create a new subscription for recurring payments.",
        tags: [],
        parameters: [
          {
            name: "customerEmail",
            type: "string",
            location: "body",
            required: true,
            description: "Customer email address"
          },
          {
            name: "amount",
            type: "string",
            location: "body",
            required: true,
            description: "Subscription amount (e.g., '29.99')"
          },
          {
            name: "interval",
            type: "string",
            location: "body",
            required: false,
            description: "Billing interval: 'monthly' or 'yearly' (default: 'monthly')"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const subscription = await pay.subscriptions.create({
  customerEmail: "customer@example.com",
  amount: "29.99",
  interval: "monthly"
});`
        },
        response: {
          status: 200,
          body: {
            id: "sub_abc123",
            customerEmail: "customer@example.com",
            amount: "29.99",
            currency: "USDC",
            interval: "monthly",
            status: "active",
            createdAt: "2024-01-15T10:00:00Z"
          }
        }
      },
      {
        id: "list-subscriptions",
        title: "List Subscriptions",
        method: "GET",
        path: "/api/subscriptions",
        description: "Get a list of all subscriptions.",
        tags: [],
        parameters: [],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const subscriptions = await pay.subscriptions.list();`
        },
        response: {
          status: 200,
          body: [
            {
              id: "sub_abc123",
              customerEmail: "customer@example.com",
              amount: "29.99",
              status: "active"
            }
          ]
        }
      },
      {
        id: "pause-subscription",
        title: "Pause Subscription",
        method: "POST",
        path: "/api/subscriptions/:id/pause",
        description: "Pause an active subscription. Billing will be suspended until resumed.",
        tags: [],
        parameters: [
          {
            name: "id",
            type: "string",
            location: "path",
            required: true,
            description: "Subscription ID"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const subscription = await pay.subscriptions.pause('sub_abc123');`
        },
        response: {
          status: 200,
          body: {
            id: "sub_abc123",
            status: "paused"
          }
        }
      },
      {
        id: "cancel-subscription",
        title: "Cancel Subscription",
        method: "POST",
        path: "/api/subscriptions/:id/cancel",
        description: "Cancel a subscription permanently. This action cannot be undone.",
        tags: [],
        parameters: [
          {
            name: "id",
            type: "string",
            location: "path",
            required: true,
            description: "Subscription ID"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const subscription = await pay.subscriptions.cancel('sub_abc123');`
        },
        response: {
          status: 200,
          body: {
            id: "sub_abc123",
            status: "cancelled"
          }
        }
      }
    ]
  },
  {
    id: "webhooks",
    title: "Webhooks",
    icon: Webhook,
    endpoints: [
      {
        id: "create-webhook",
        title: "Create Webhook Subscription",
        method: "POST",
        path: "/api/webhooks/subscriptions",
        description: "Create a new webhook subscription to receive event notifications.",
        tags: [],
        parameters: [
          {
            name: "url",
            type: "string",
            location: "body",
            required: true,
            description: "Webhook URL endpoint"
          },
          {
            name: "events",
            type: "array<string>",
            location: "body",
            required: true,
            description: "Array of event types to subscribe to"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const webhook = await pay.webhooks.create({
  url: "https://your-app.com/webhooks",
  events: ["payment.finalized", "payment.refunded"]
});`
        },
        response: {
          status: 200,
          body: {
            id: "wh_abc123",
            url: "https://your-app.com/webhooks",
            events: ["payment.finalized", "payment.refunded"],
            active: true,
            secret: "whsec_...",
            createdAt: "2024-01-15T10:00:00Z"
          }
        }
      },
      {
        id: "list-webhooks",
        title: "List Webhook Subscriptions",
        method: "GET",
        path: "/api/webhooks/subscriptions",
        description: "Get a list of all webhook subscriptions for your account.",
        tags: [],
        parameters: [],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const webhooks = await pay.webhooks.list();`
        },
        response: {
          status: 200,
          body: [
            {
              id: "wh_abc123",
              url: "https://your-app.com/webhooks",
              events: ["payment.finalized"],
              active: true,
              createdAt: "2024-01-15T10:00:00Z"
            }
          ]
        }
      },
      {
        id: "get-webhook-events",
        title: "Get Webhook Events",
        method: "GET",
        path: "/api/webhooks/events",
        description: "Retrieve a list of webhook events that have been sent.",
        tags: [],
        parameters: [
          {
            name: "limit",
            type: "integer",
            location: "query",
            required: false,
            description: "Maximum number of events to return (default: 100)"
          }
        ],
        codeExample: {
          javascript: `import { RailorPay } from 'railorpay';

const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);

const events = await pay.webhooks.getEvents({ limit: 50 });`
        },
        response: {
          status: 200,
          body: [
            {
              id: "evt_abc123",
              type: "payment.finalized",
              data: {
                payment: {
                  id: "pay_abc123",
                  status: "finalized"
                }
              },
              createdAt: "2024-01-15T10:05:00Z"
            }
          ]
        }
      }
    ]
  }
];

interface GeneralDoc {
  id: string;
  title: string;
  icon: any;
  content: React.ReactNode;
  section?: "getting-started" | "documentation" | "features";
  badge?: string;
  children?: GeneralDoc[];
}

const generalDocs: GeneralDoc[] = [
  {
    id: "introduction",
    title: "Introduction",
    icon: BookOpen,
    section: "getting-started",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">ArcPay Systems is now Railor Pay</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed">
            Railor Pay, formerly ArcPay Systems, accepts stablecoin payments on Arc. Use the railorpay package for JavaScript and Python. The API creates hosted checkouts and reports their status.
          </p>
          <p className="mt-4">Download the SDK for your server, then run the install command from the download directory.</p>
          <div className="flex flex-wrap gap-4 my-3 underline">
            <a download href="/sdk/railorpay-0.5.0.tgz">JavaScript SDK ↓</a>
            <a download href="/sdk/railorpay-0.5.0-py3-none-any.whl">Python SDK ↓</a>
          </div>
        </div>
        <div>
          <h3 className="text-xl font-semibold mb-3">Product catalog</h3>
          <p>Create a single server key under <a className="underline" href="/developers/api-keys">API access</a>. Enable product read, product write and payment creation. Store your pay_ key on the server. Test and live catalogs are separate.</p>
          <pre className="my-4 overflow-auto rounded-xl bg-zinc-900 p-4 text-white"><code>{`import RailorPay from "railorpay";
const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);
const item = await pay.products.create({ name: "Studio pass", price: "100.00" });
const { checkout_url } = await pay.products.checkout(item.id);`}</code></pre>
          <p className="mb-5">POST /api/products stores a decimal price. Use GET to list, PATCH /api/products/:id to update and POST /api/products/:id/checkout to sell. Pass quantity and an optional idempotencyKey. Set active to false to archive. Destinations are USDC (Arc), EURC (Arc), USDC_BASE and USDC_SOLANA. Enable custom receiving wallets and supply solanaWallet for Solana.</p>
          <h3 className="text-xl font-semibold mb-3">Checkout in three lines</h3>
          <p>Link a receiving wallet, install the downloaded SDK and set <code>RAILOR_PAY_SECRET_KEY</code> on your server. Start with a test key. To use your local API, also set <code>RAILOR_PAY_BASE_URL</code> to its origin.</p>
          {Object.entries(quickstart).map(([language,example])=><div className="my-5" key={language}><b>{language}</b>
            <pre className="p-4 my-2 rounded-xl bg-zinc-900 text-white overflow-auto"><code>{language==="Python"?"pip install ./railorpay-0.5.0-py3-none-any.whl":"npm install ./railorpay-0.5.0.tgz"}</code></pre>
            <pre className="p-4 my-2 rounded-xl bg-zinc-900 text-white overflow-auto"><code>{example}</code></pre>
          </div>)}
          <p className="mb-5">The default is USDC. Pass <code>"EURC"</code> as the second argument for euro payments. Send the URL to your customer. Confirm payment through the API before fulfilling the order.</p>
          <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Getting Started</h3>
          <p className="text-[var(--pay-muted)] mb-4">
            To get started with Railor Pay, you'll need to:
          </p>
          <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)]">
            <li>Create an account and obtain your API key from the dashboard</li>
            <li>Install the Railor Pay SDK for your preferred language</li>
            <li>Initialize the SDK with your API key</li>
            <li>Create your first payment</li>
          </ol>
        </div>
        <div>
          <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Key Features</h3>
          <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
            <li>On-chain confirmation on Arc</li>
            <li>Optional USDC wallet funding from Solana, Base or Ethereum with Circle CCTP. Customers approve the merchant payment separately.</li>
            <li>White-label checkout and receipts. Save your name and logo in Settings, then choose a button color and support email under White-label checkout. Shared links use the hosted Railor Pay domain.</li>
            <li>Settle USDC on Arc, Base or Solana. EURC settles on Arc only.</li>
            <li>Set paymentChainId to 5042 for Arc, 8453 for Base or 101 for Solana. For test payments use 5042002, 84532 or 103 respectively. Include solanaWallet for Solana orders.</li>
            <li>Customers can bridge native USDC from Ethereum, Base, Solana or Arc using Circle CCTP. Exchange USDT separately before funding. Always wait for order confirmation.</li>
            <li>Webhook notifications for payment events</li>
            <li>Comprehensive API for payment management</li>
            <li>Secure and reliable infrastructure</li>
          </ul>
        </div>
      </div>
    )
  },
  {
    id: "why-arc-pay",
    title: "Why Railor Pay",
    icon: HelpCircle,
    section: "getting-started",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Why Railor Pay?</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Railor Pay provides hosted stablecoin checkout, payment links, invoices and payment status webhooks.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">⚡</span>
              On-chain confirmation
            </h3>
            <p className="text-[var(--pay-muted)]">
              Track each payment through confirmation on the configured Arc network.
            </p>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">💰</span>
              Lower Fees
            </h3>
            <p className="text-[var(--pay-muted)]">
              Railor Pay charges a 0.5% processing fee. Any applicable network costs are separate.
            </p>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">🌍</span>
              Global Reach
            </h3>
            <p className="text-[var(--pay-muted)]">
              Accept payments from anywhere in the world without worrying about currency conversions
              or international fees. Stablecoins provide a universal payment method.
            </p>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">🔒</span>
              Non-Custodial
            </h3>
            <p className="text-[var(--pay-muted)]">
              Railor Pay never holds your funds. Payments go directly from customer wallets to your
              wallet.
            </p>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">🚀</span>
              Developer-Friendly
            </h3>
            <p className="text-[var(--pay-muted)]">
              Simple REST API, comprehensive documentation, and SDKs for popular languages make
              integration quick and straightforward. Get up and running in minutes, not days.
            </p>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3 flex items-center gap-2">
              <span className="text-[var(--pay-wine)]">💎</span>
              Multiple Stablecoins
            </h3>
            <p className="text-[var(--pay-muted)]">
              Support for USDC and EURC gives you flexibility to accept payments in different
              stablecoins based on your business needs and customer preferences.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "migrate-to-railor-pay",
    title: "Migrate to Railor Pay",
    icon: ArrowRight,
    section: "getting-started",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Migrate to Railor Pay</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Switching to Railor Pay is straightforward. Follow this guide to migrate from your current
            payment processor with minimal disruption to your business.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Step 1: Create Your Railor Pay Account</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Sign up for an Railor Pay account and complete the merchant verification process. This
              typically takes just a few minutes.
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Visit the Railor Pay dashboard</li>
              <li>Create your merchant account</li>
              <li>Complete business verification</li>
              <li>Create your pay_ key</li>
            </ol>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Step 2: Install the Railor Pay SDK</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Install the Railor Pay SDK for your preferred programming language:
            </p>
            <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4 mb-4">
              <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
                <code>{`# JavaScript/TypeScript
npm install ./railorpay-0.5.0.tgz

# Python
pip install ./railorpay-0.5.0-py3-none-any.whl  # Python SDK package name

# Or use our REST API directly`}</code>
              </pre>
            </div>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Step 3: Update Your Integration</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Replace your current payment processor calls with Railor Pay API calls. The API is
              designed to be intuitive and similar to other payment processors:
            </p>
            <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4 mb-4">
              <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
                <code>{`${quickstart.JavaScript}`}</code>
              </pre>
            </div>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Step 4: Update Webhooks</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Update your webhook endpoints to handle Railor Pay events. Common events include:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li><code className="text-[var(--pay-wine)]">payment.created</code> - Payment created</li>
              <li><code className="text-[var(--pay-wine)]">payment.confirmed</code> - Payment confirmed</li>
              <li><code className="text-[var(--pay-wine)]">payment.failed</code> - Payment failed</li>
              <li><code className="text-[var(--pay-wine)]">payment.refunded</code> - Payment refunded</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Step 5: Test Your Integration</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Use Railor Pay's test mode to verify your integration works correctly before going live:
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Enable test mode in your dashboard</li>
              <li>Create test payments</li>
              <li>Verify webhook delivery</li>
              <li>Test error scenarios</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Need Help?</h3>
            <p className="text-[var(--pay-muted)]">
              Our support team is here to help with your migration. Contact us at{" "}
              <a href="mailto:hello@railor.xyz" className="text-[var(--pay-wine)] hover:underline">
                hello@railor.xyz
              </a>{" "}
              or check our documentation for detailed migration guides.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "error-codes",
    title: "Error Codes",
    icon: FileText,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Error Codes</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Railor Pay uses standard HTTP status codes and returns detailed error messages to help you
            diagnose and resolve issues quickly.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-[#f8dfd7] text-[#942a19]">400</Badge>
              <h3 className="text-lg font-semibold text-[var(--pay-ink)]">Bad Request</h3>
            </div>
            <p className="text-[var(--pay-muted)] text-sm mb-2">
              The request was malformed or missing required parameters.
            </p>
            <code className="text-xs text-[var(--pay-ink)] bg-[var(--pay-white)] p-2 rounded block">
              {"{ \"error\": \"Invalid amount format\" }"}
            </code>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-[#f8dfd7] text-[#942a19]">401</Badge>
              <h3 className="text-lg font-semibold text-[var(--pay-ink)]">Unauthorized</h3>
            </div>
            <p className="text-[var(--pay-muted)] text-sm mb-2">
              The API key is missing or invalid.
            </p>
            <code className="text-xs text-[var(--pay-ink)] bg-[var(--pay-white)] p-2 rounded block">
              {"{ \"error\": \"Invalid API key\" }"}
            </code>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-[#f8dfd7] text-[#942a19]">404</Badge>
              <h3 className="text-lg font-semibold text-[var(--pay-ink)]">Not Found</h3>
            </div>
            <p className="text-[var(--pay-muted)] text-sm mb-2">
              The requested resource was not found.
            </p>
            <code className="text-xs text-[var(--pay-ink)] bg-[var(--pay-white)] p-2 rounded block">
              {"{ \"error\": \"Payment not found\" }"}
            </code>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-[#f6e7ce] text-[#70430a]">429</Badge>
              <h3 className="text-lg font-semibold text-[var(--pay-ink)]">Too Many Requests</h3>
            </div>
            <p className="text-[var(--pay-muted)] text-sm mb-2">
              Rate limit exceeded. Please retry after the specified time.
            </p>
            <code className="text-xs text-[var(--pay-ink)] bg-[var(--pay-white)] p-2 rounded block">
              {"{ \"error\": \"Rate limit exceeded\", \"retryAfter\": 60 }"}
            </code>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <Badge className="bg-[#f8dfd7] text-[#942a19]">500</Badge>
              <h3 className="text-lg font-semibold text-[var(--pay-ink)]">Internal Server Error</h3>
            </div>
            <p className="text-[var(--pay-muted)] text-sm mb-2">
              An unexpected error occurred on the server.
            </p>
            <code className="text-xs text-[var(--pay-ink)] bg-[var(--pay-white)] p-2 rounded block">
              {"{ \"error\": \"Internal server error\" }"}
            </code>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "transaction-failures",
    title: "Transaction Failures",
    icon: FileText,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Transaction Failures</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Understanding why transactions fail and how to handle them is crucial for building
            a robust payment system.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Common Failure Reasons</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Insufficient Balance:</strong> The payer's wallet doesn't have enough funds</li>
              <li><strong className="text-[var(--pay-ink)]">Network Congestion:</strong> High network activity causing delays</li>
              <li><strong className="text-[var(--pay-ink)]">Invalid Address:</strong> The recipient address is invalid or not on the correct network</li>
              <li><strong className="text-[var(--pay-ink)]">Gas Estimation Failed:</strong> Unable to estimate gas for the transaction</li>
              <li><strong className="text-[var(--pay-ink)]">User Rejected:</strong> The user rejected the transaction in their wallet</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Handling Failures</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              When a transaction fails, the payment status will be updated to "failed" and you'll
              receive a webhook notification. You should:
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Check the payment status via the API</li>
              <li>Notify the user about the failure</li>
              <li>Provide clear instructions on how to retry</li>
              <li>Log the error for debugging purposes</li>
            </ol>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Retry Logic</h3>
            <p className="text-[var(--pay-muted)]">
              Implement exponential backoff when retrying failed transactions. Wait at least 5 seconds
              before the first retry, then double the wait time for each subsequent retry.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "problem-with-payment-gateway",
    title: "Problem with Payment Gateway",
    icon: AlertCircle,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Problem with Payment Gateway</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Common issues you might encounter when integrating with payment gateways and how to
            resolve them effectively.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Payment Not Processing</h3>
            <p className="text-[var(--pay-muted)] mb-3">
              If payments are not being processed, check the following:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify your API key is correct and active</li>
              <li>Check that your merchant wallet address is properly configured</li>
              <li>Ensure you're using the correct network (testnet vs mainnet)</li>
              <li>Verify the payment amount is valid and within limits</li>
              <li>Check network connectivity and API endpoint availability</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Webhook Not Receiving Events</h3>
            <p className="text-[var(--pay-muted)] mb-3">
              If webhooks are not being delivered:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify your webhook URL is publicly accessible (not localhost)</li>
              <li>Check that your webhook endpoint returns a 200 status code</li>
              <li>Ensure your server can handle POST requests</li>
              <li>Verify webhook signature validation is working correctly</li>
              <li>Check webhook event logs in your dashboard</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Authentication Errors</h3>
            <p className="text-[var(--pay-muted)] mb-3">
              If you're getting authentication errors:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify your API key is included in the Authorization header</li>
              <li>Check that the API key format is correct: <code className="text-[var(--pay-wine)]">Bearer YOUR_API_KEY</code></li>
              <li>Ensure your API key hasn't been revoked or expired</li>
              <li>Verify you're using the correct API key for your environment (test vs live)</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Rate Limiting Issues</h3>
            <p className="text-[var(--pay-muted)] mb-3">
              If you're hitting rate limits:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Implement exponential backoff in your retry logic</li>
              <li>Cache responses when possible to reduce API calls</li>
              <li>Batch requests when the API supports it</li>
              <li>Monitor your API usage in the dashboard</li>
              <li>Contact support if you need higher rate limits</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Still Having Issues?</h3>
            <p className="text-[var(--pay-muted)]">
              If you're still experiencing problems, check our{" "}
              <a href="#arc-pay-problem-solutions" className="text-[var(--pay-wine)] hover:underline">
                Problem Solutions
              </a>{" "}
              page or contact our support team for assistance.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "arc-pay-problem-solutions",
    title: "Railor Pay Problem Solutions",
    icon: Wrench,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Railor Pay Problem Solutions</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Comprehensive solutions to common problems you might encounter when using Railor Pay.
            Follow these step-by-step guides to resolve issues quickly.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <div className="flex items-center gap-3 mb-3">
              <Badge className="bg-[#e0ede4] text-[#205c48]">Solution 1</Badge>
              <h3 className="text-xl font-semibold text-[var(--pay-ink)]">Payment Stuck in Pending Status</h3>
            </div>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Problem:</strong> Payment remains in "pending" status and never confirms.
            </p>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Solution:</strong>
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Check the transaction hash on the blockchain explorer</li>
              <li>Verify the transaction was actually sent and confirmed</li>
              <li>If transaction exists, wait for the automatic confirmation (usually within 1-2 minutes)</li>
              <li>If transaction doesn't exist, the user may not have completed the payment</li>
              <li>Use the manual confirmation endpoint if needed: <code className="text-[var(--pay-wine)]">POST /api/payments/confirm</code></li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <div className="flex items-center gap-3 mb-3">
              <Badge className="bg-[#e0ede4] text-[#205c48]">Solution 2</Badge>
              <h3 className="text-xl font-semibold text-[var(--pay-ink)]">Webhook Signature Verification Failing</h3>
            </div>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Problem:</strong> Webhook signature validation is failing.
            </p>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Solution:</strong>
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify you're using the correct webhook secret from your dashboard</li>
              <li>Ensure you're using the raw request body (not parsed JSON) for signature calculation</li>
              <li>Check that you're using HMAC-SHA256 for signature generation</li>
              <li>Verify the timestamp header is within the acceptable window (usually 5 minutes)</li>
              <li>Compare your signature calculation with our example code in the documentation</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <div className="flex items-center gap-3 mb-3">
              <Badge className="bg-[#e0ede4] text-[#205c48]">Solution 3</Badge>
              <h3 className="text-xl font-semibold text-[var(--pay-ink)]">Incorrect Settlement Amount</h3>
            </div>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Problem:</strong> Settlement amount doesn't match expected value.
            </p>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Solution:</strong>
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Check if merchant fees are being applied (verify fee percentage in metadata)</li>
              <li>Verify the settlement currency matches your expectation (USDC or EURC)</li>
              <li>Check for any payment splits configured in your account</li>
              <li>Review the payment details in your dashboard for fee breakdown</li>
              <li>Contact support if the discrepancy persists</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <div className="flex items-center gap-3 mb-3">
              <Badge className="bg-[#e0ede4] text-[#205c48]">Solution 4</Badge>
              <h3 className="text-xl font-semibold text-[var(--pay-ink)]">Payment Link Not Working</h3>
            </div>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Problem:</strong> Payment link returns 404 or doesn't load.
            </p>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Solution:</strong>
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify the payment ID in the URL is correct</li>
              <li>Check that the payment hasn't expired (check expiresAt field)</li>
              <li>Ensure the payment belongs to your merchant account</li>
              <li>Verify the base URL is correct (should be your Railor Pay domain)</li>
              <li>Check browser console for any JavaScript errors</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <div className="flex items-center gap-3 mb-3">
              <Badge className="bg-[#e0ede4] text-[#205c48]">Solution 5</Badge>
              <h3 className="text-xl font-semibold text-[var(--pay-ink)]">Refund Not Processing</h3>
            </div>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Problem:</strong> Refund request is created but not completing.
            </p>
            <p className="text-[var(--pay-muted)] mb-3">
              <strong className="text-[var(--pay-ink)]">Solution:</strong>
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)] ml-4">
              <li>Verify the original payment is in "confirmed" status</li>
              <li>Check that the refund amount doesn't exceed the original payment amount</li>
              <li>Ensure you have sufficient balance for the refund</li>
              <li>Verify the refund transaction was sent from your wallet</li>
              <li>Use the complete refund endpoint with the transaction hash</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Still Need Help?</h3>
            <p className="text-[var(--pay-muted)]">
              If none of these solutions resolve your issue, please contact our support team at{" "}
              <a href="mailto:hello@railor.xyz" className="text-[var(--pay-wine)] hover:underline">
                hello@railor.xyz
              </a>{" "}
              with details about your problem, including error messages and payment IDs.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "metadata-guide",
    title: "Metadata Guide",
    icon: FileText,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Metadata Guide</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Metadata allows you to attach custom data to payments for tracking, analytics, and
            integration with your existing systems.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Using Metadata</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              You can include metadata when creating a payment:
            </p>
            <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
              <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
                <code>{`{
  "amount": "100.00",
  "currency": "USDC",
  "metadata": {
    "orderId": "order_123",
    "customerId": "cust_456",
    "productImages": ["https://..."],
    "merchantFeePercentage": 2.5
  }
}`}</code>
              </pre>
            </div>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Common Use Cases</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Order Tracking:</strong> Link payments to orders in your system</li>
              <li><strong className="text-[var(--pay-ink)]">Customer Identification:</strong> Store customer IDs for analytics</li>
              <li><strong className="text-[var(--pay-ink)]">Product Images:</strong> Display product images on checkout pages</li>
              <li><strong className="text-[var(--pay-ink)]">Merchant Fees:</strong> Configure custom fee percentages</li>
              <li><strong className="text-[var(--pay-ink)]">Custom Fields:</strong> Store any additional data you need</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Best Practices</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Keep metadata under 10KB in size</li>
              <li>Use consistent key names across your application</li>
              <li>Don't store sensitive information in metadata</li>
              <li>Validate metadata structure before sending</li>
            </ul>
          </div>
        </div>
      </div>
    )
  },
  // Features Section
  {
    id: "products",
    title: "Products",
    icon: Package,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Products</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Create and manage products in your Railor Pay catalog. Products represent the goods or services
            you sell and can be linked to one-time payments or recurring subscriptions.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Creating Products</h3>
            <p className="text-[var(--pay-muted)] mb-4">
              Products can be created via the API or dashboard. Each product can have:
            </p>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li>A unique name and description</li>
              <li>Multiple pricing tiers (USDC, EURC)</li>
              <li>Product images for checkout display</li>
              <li>Metadata for custom integrations</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`const product = await pay.products.create({
  name: "Pro Plan",
  description: "Full access to all features",
  prices: [
    { amount: "29.99", currency: "USDC", interval: "monthly" },
    { amount: "299.00", currency: "USDC", interval: "yearly" }
  ]
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "one-time-payments",
    title: "One-Time Payments",
    icon: CreditCard,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">One-Time Payments</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Accept single, one-time payments for products or services. Perfect for e-commerce,
            digital goods, or any transaction that doesn't require recurring billing.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">How It Works</h3>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Create a payment intent with the amount and currency</li>
              <li>Redirect the customer to the checkout URL</li>
              <li>Customer pays with their connected wallet</li>
              <li>Receive webhook notification on completion</li>
              <li>Funds settle instantly to your wallet</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Use Cases</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">E-commerce:</strong> Product purchases, cart checkout</li>
              <li><strong className="text-[var(--pay-ink)]">Digital Goods:</strong> Software licenses, NFTs, downloads</li>
              <li><strong className="text-[var(--pay-ink)]">Services:</strong> Consulting fees, one-time services</li>
              <li><strong className="text-[var(--pay-ink)]">Donations:</strong> One-time contributions</li>
            </ul>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "subscriptions-feature",
    title: "Subscriptions",
    icon: RefreshCcw,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Subscriptions</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Set up recurring billing for your customers with flexible subscription plans.
            Support for monthly, yearly, and custom billing intervals.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Subscription Features</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Flexible Billing:</strong> Monthly, yearly, or custom intervals</li>
              <li><strong className="text-[var(--pay-ink)]">Trial Periods:</strong> Offer free trials before charging</li>
              <li><strong className="text-[var(--pay-ink)]">Proration:</strong> Handle plan upgrades/downgrades seamlessly</li>
              <li><strong className="text-[var(--pay-ink)]">Pause & Resume:</strong> Let customers pause subscriptions</li>
              <li><strong className="text-[var(--pay-ink)]">Cancellation:</strong> Immediate or end-of-period cancellation</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`const subscription = await pay.subscriptions.create({
  customerEmail: "user@example.com",
  priceId: "price_pro_monthly",
  trialDays: 14,
  metadata: { userId: "user_123" }
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "usage-based-billing",
    title: "Usage Based Billing",
    icon: BarChart3,
    section: "features",
    badge: "NEW",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Usage Based Billing</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Charge customers based on their actual usage. Perfect for APIs, cloud services,
            and any product where consumption varies.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">How It Works</h3>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Define usage meters (API calls, storage, bandwidth, etc.)</li>
              <li>Report usage events as they occur</li>
              <li>System aggregates usage over the billing period</li>
              <li>Generate invoice based on tiered pricing</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Pricing Models</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Per Unit:</strong> Fixed price per unit of usage</li>
              <li><strong className="text-[var(--pay-ink)]">Tiered:</strong> Different prices at different usage levels</li>
              <li><strong className="text-[var(--pay-ink)]">Volume:</strong> Price decreases as usage increases</li>
              <li><strong className="text-[var(--pay-ink)]">Graduated:</strong> Different tiers for different portions of usage</li>
            </ul>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "seat-based-billing",
    title: "Seat-Based Billing",
    icon: Users,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Seat-Based Billing</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Charge per user or seat in your application. Ideal for team-based SaaS products
            where pricing scales with the number of users.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Features</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Per Seat Pricing:</strong> Fixed price per user per billing cycle</li>
              <li><strong className="text-[var(--pay-ink)]">Automatic Proration:</strong> Adjust charges when seats are added/removed</li>
              <li><strong className="text-[var(--pay-ink)]">Seat Minimums:</strong> Set minimum seat requirements</li>
              <li><strong className="text-[var(--pay-ink)]">Seat Caps:</strong> Limit maximum seats per subscription</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`// Update seat count
await pay.subscriptions.updateSeats('sub_123', {
  quantity: 15,
  prorate: true
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "hybrid-billing",
    title: "Hybrid Billing",
    icon: BarChart3,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Hybrid Billing</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Combine multiple billing models for complex pricing strategies. Mix flat fees,
            usage-based charges, and seat-based pricing in a single subscription.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Common Combinations</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Base + Usage:</strong> Monthly fee plus per-unit charges</li>
              <li><strong className="text-[var(--pay-ink)]">Seat + Usage:</strong> Per-user fee plus consumption</li>
              <li><strong className="text-[var(--pay-ink)]">Tiered + Overage:</strong> Included quota with overage fees</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`const subscription = await pay.subscriptions.create({
  customerEmail: "enterprise@company.com",
  items: [
    { priceId: "price_base_monthly" },      // $99/mo base
    { priceId: "price_per_seat", quantity: 10 }, // $15/seat
    { priceId: "price_api_calls" }          // $0.001/call
  ]
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "customers",
    title: "Customers",
    icon: Users,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Customers</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Manage your customer database within Railor Pay. Store customer information,
            payment methods, and track their transaction history.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Customer Data</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Email and contact information</li>
              <li>Connected wallet addresses</li>
              <li>Payment history and invoices</li>
              <li>Active subscriptions</li>
              <li>Custom metadata fields</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`const customer = await pay.customers.create({
  email: "customer@example.com",
  name: "John Doe",
  metadata: {
    userId: "user_123",
    plan: "enterprise"
  }
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "discounts",
    title: "Discounts",
    icon: Percent,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Discounts</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Create promotional codes and discounts to attract and retain customers.
            Support for percentage and fixed-amount discounts.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Discount Types</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Percentage Off:</strong> 10%, 20%, 50% discounts</li>
              <li><strong className="text-[var(--pay-ink)]">Fixed Amount:</strong> $10 off, $50 off</li>
              <li><strong className="text-[var(--pay-ink)]">First Payment:</strong> Discount on initial charge only</li>
              <li><strong className="text-[var(--pay-ink)]">Recurring:</strong> Apply to all payments</li>
              <li><strong className="text-[var(--pay-ink)]">Limited Use:</strong> Set maximum redemptions</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`const coupon = await pay.coupons.create({
  code: "WELCOME20",
  percentOff: 20,
  duration: "once", // or "repeating", "forever"
  maxRedemptions: 100,
  expiresAt: "2025-12-31T23:59:59Z"
});`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "transactions",
    title: "Transactions",
    icon: Receipt,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Transactions</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            View and manage all transactions across your account. Track payment status,
            view transaction details, and export reports.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Transaction States</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Pending:</strong> Payment initiated, awaiting confirmation</li>
              <li><strong className="text-[var(--pay-ink)]">Confirmed:</strong> Transaction confirmed on blockchain</li>
              <li><strong className="text-[var(--pay-ink)]">Finalized:</strong> Payment completed and settled</li>
              <li><strong className="text-[var(--pay-ink)]">Failed:</strong> Transaction failed or expired</li>
              <li><strong className="text-[var(--pay-ink)]">Refunded:</strong> Payment has been refunded</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Transaction Details</h3>
            <p className="text-[var(--pay-muted)]">
              Each transaction includes the payment amount, currency, payer wallet,
              transaction hash, block explorer link, and timestamp information.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "entitlements",
    title: "Entitlements",
    icon: Shield,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Entitlements</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Define what features or access levels customers receive based on their
            subscription plan. Map products to feature flags.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">How Entitlements Work</h3>
            <ol className="list-decimal list-inside space-y-2 text-[var(--pay-muted)]">
              <li>Define entitlements (features, limits, access levels)</li>
              <li>Associate entitlements with products/prices</li>
              <li>Query customer entitlements via API</li>
              <li>Gate features based on entitlement status</li>
            </ol>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-4">
            <pre className="text-sm font-mono text-[var(--pay-ink)] overflow-x-auto">
              <code>{`// Check customer entitlements
const entitlements = await pay.entitlements.list({
  customerId: "cust_123"
});

if (entitlements.includes("premium_features")) {
  // Enable premium features
}`}</code>
            </pre>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "payouts-balances",
    title: "Payouts and Balances",
    icon: Wallet,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Payouts and Balances</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Manage your funds and track your account balance. Railor Pay provides instant
            settlement directly to your wallet.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Balance Overview</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">Available:</strong> Funds ready for withdrawal</li>
              <li><strong className="text-[var(--pay-ink)]">Pending:</strong> Payments awaiting confirmation</li>
              <li><strong className="text-[var(--pay-ink)]">Reserved:</strong> Funds held for refunds</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">On-chain confirmation</h3>
            <p className="text-[var(--pay-muted)]">
              Unlike traditional payment processors, Railor Pay settles payments instantly
              to your connected wallet. No waiting days for funds to become available.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "account-management",
    title: "Account Management",
    icon: Settings,
    section: "features",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Account Management</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Configure your merchant account settings, manage API keys, set up team members,
            and customize your integration.
          </p>
        </div>
        <div className="space-y-4">
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Account Settings</h3>
            <ul className="list-disc list-inside space-y-2 text-[var(--pay-muted)]">
              <li><strong className="text-[var(--pay-ink)]">API Keys:</strong> Manage your server key and its permissions</li>
              <li><strong className="text-[var(--pay-ink)]">Team Members:</strong> Invite team members with roles</li>
              <li><strong className="text-[var(--pay-ink)]">Webhooks:</strong> Configure webhook endpoints</li>
              <li><strong className="text-[var(--pay-ink)]">Branding:</strong> Customize checkout appearance</li>
              <li><strong className="text-[var(--pay-ink)]">Notifications:</strong> Set up email notifications</li>
            </ul>
          </div>
          <div className="bg-[var(--pay-white)] border border-[var(--pay-line)] rounded-lg p-6">
            <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-3">Security</h3>
            <p className="text-[var(--pay-muted)]">
              Enable two-factor authentication, set up IP whitelisting, and manage
              access permissions for your team members.
            </p>
          </div>
        </div>
      </div>
    )
  },
  {
    id: "changelog",
    title: "Changelog",
    icon: History,
    section: "documentation",
    content: (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-[var(--pay-ink)] mb-4">Changelog</h2>
          <p className="text-[var(--pay-muted)] text-lg leading-relaxed mb-6">
            Track all Railor Pay releases, new features, improvements, and platform updates. Complete version history with detailed changelogs for each release.
          </p>
        </div>

        <div>
          <h3 className="text-xl font-semibold text-[var(--pay-ink)] mb-4">Version Logs</h3>
          <div className="space-y-6">
            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v1.0.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">January 2025</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Initial production release. Core payment processing with full lifecycle management, invoice system, webhook notifications, refund processing, on-chain proof layer, merchant badge SBT, QR code payments, premium features with email system, subscription management, payout system, fee and split tracking, AI Assistant integration, and comprehensive dashboard analytics.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.9.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">December 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Phase 3 features: Subscriptions with recurring billing, pause/resume functionality, and customer portal. Payout system with multi-chain support. Fee and split management with ledger tracking. Enhanced webhook events for subscription lifecycle.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.8.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">November 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Premium features launch: Premium and Enterprise tier subscriptions, custom QR code branding, advanced analytics dashboard, transactional email system with opt-in controls, platform fee discounts, and priority support. Email system with rate limiting and audit trails.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.7.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">October 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    AI Assistant integration: Natural language payment processing, conversational API help, and developer assistance. Enhanced invoice system with automatic payment tracking and reminders. Improved webhook reliability with retry logic and event tracking.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.6.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">September 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Phase 2 features: Invoice management system, refund processing with non-custodial architecture, on-chain payment proof layer with smart contracts, merchant badge SBT (Soulbound Token) for verified merchants, QR code payment generation, and enhanced payment analytics.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.5.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">August 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Webhook system: HMAC-signed webhooks with event subscriptions, retry logic, and comprehensive event tracking. Payment links generation. API key management with secure rotation. Enhanced merchant dashboard with payment analytics and CSV export.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.4.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">July 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Multi-currency support: USDC and EURC stablecoins. Treasury management with balance tracking. Customer management system. Cross-chain bridge integration with CCTP support. Enhanced checkout with smart payment method detection.
                  </p>
                </div>
              </div>
            </div>

            {/* Version Entry */}
            <div className="border-b border-[var(--pay-line)] pb-6 last:border-0">
              <div className="flex items-start gap-6 flex-wrap">
                <div className="min-w-[120px]">
                  <a href="#" className="text-[var(--pay-wine)] hover:underline font-mono text-sm">
                    v0.4.0
                  </a>
                  <p className="text-[var(--pay-muted)] text-sm mt-1">June 2024</p>
                </div>
                <div className="flex-1 min-w-[300px]">
                  <p className="text-[var(--pay-muted)] leading-relaxed">
                    Core payment processing: Full payment lifecycle (created, pending, confirmed, failed, expired), ARC blockchain integration with transaction verification, WalletConnect integration, non-custodial architecture, and production-ready payment gateway.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }
];

const sections = [
  { id: "getting-started", title: "Getting started" },
  { id: "features", title: "Features" },
  { id: "documentation", title: "Guides" },
] as const;

const languages = [
  { id: "javascript", title: "JavaScript" },
  { id: "python", title: "Python" },
  { id: "curl", title: "cURL" },
] as const;

type Language = (typeof languages)[number]["id"];

function readDocId() {
  return typeof window === "undefined" ? "home" : window.location.hash.slice(1) || "home";
}

function groupForDoc(docId: string) {
  return apiGroups.find(group => group.id === docId || group.endpoints.some(endpoint => endpoint.id === docId));
}

export default function Docs() {
  const [activeId, setActiveId] = useState(readDocId);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set([groupForDoc(readDocId())?.id ?? "payments"]));
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>("javascript");
  const [copyFeedback, setCopyFeedback] = useState<{ id: string; success: boolean } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const copyReset = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const syncDoc = () => {
      const docId = readDocId();
      setActiveId(docId);
      setNavigationOpen(false);
      setSearchQuery("");
      window.scrollTo({ top: 0, behavior: "instant" });
      const group = groupForDoc(docId);
      if (group) setExpandedGroups(previous => new Set([...previous, group.id]));
    };
    window.addEventListener("hashchange", syncDoc);
    window.addEventListener("popstate", syncDoc);
    return () => {
      window.removeEventListener("hashchange", syncDoc);
      window.removeEventListener("popstate", syncDoc);
      clearTimeout(copyReset.current);
    };
  }, []);

  const currentGroup = groupForDoc(activeId);
  const currentEndpoint = currentGroup?.endpoints.find(endpoint => endpoint.id === activeId) ?? currentGroup?.endpoints[0];
  const currentGeneralDoc = generalDocs.find(doc => doc.id === activeId) ?? (currentEndpoint ? undefined : generalDocs[0]);
  const query = searchQuery.trim().toLowerCase();
  const matches = (...values: string[]) => values.some(value => value.toLowerCase().includes(query));
  const filteredDocs = generalDocs.filter(doc => matches(doc.title));
  const filteredGroups = apiGroups
    .map(group => ({ ...group, endpoints: group.endpoints.filter(endpoint => matches(group.title, endpoint.title, endpoint.description, endpoint.path)) }))
    .filter(group => group.endpoints.length > 0);
  const codeExample = currentEndpoint?.codeExample[selectedLanguage] ?? currentEndpoint?.codeExample.javascript;
  const response = currentEndpoint && JSON.stringify(currentEndpoint.response.body, null, 2);
  const title = currentGeneralDoc?.title ?? currentEndpoint?.title ?? "Developer documentation";

  function selectDoc(id: string, event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (id !== readDocId()) window.history.pushState(null, "", `#${id}`);
    setActiveId(id);
    setNavigationOpen(false);
    if (window.matchMedia("(max-width: 760px)").matches) {
      requestAnimationFrame(() => {
        headingRef.current?.focus({ preventScroll: true });
        headingRef.current?.scrollIntoView({ block: "start" });
      });
    }
  }

  async function copyText(value: string, id: string) {
    clearTimeout(copyReset.current);
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback({ id, success: true });
    } catch {
      setCopyFeedback({ id, success: false });
    }
    copyReset.current = setTimeout(() => setCopyFeedback(null), 2000);
  }

  function copyLabel(id: string, fallback: string) {
    if (copyFeedback?.id !== id) return fallback;
    return copyFeedback.success ? "Copied" : "Copy failed";
  }

  function toggleGroup(id: string) {
    setExpandedGroups(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function docLink(id: string, name: string, contents: React.ReactNode) {
    return (
      <a key={id} href={`#${id}`} aria-current={id === (currentEndpoint?.id ?? currentGeneralDoc?.id) ? "location" : undefined}
        onClick={event => selectDoc(id, event)}>
        {contents}<span>{name}</span>
      </a>
    );
  }

  if (activeId === "home") {
    const entries = [
      ...generalDocs.map(doc => ({
        id: doc.id, title: doc.title, keywords: doc.id === "introduction" ? "SDK JavaScript Python quickstart" : doc.id,
      })),
      ...apiGroups.flatMap(group => group.endpoints.map(endpoint => ({
        id: endpoint.id, title: endpoint.title, keywords: [group.title, endpoint.description, endpoint.path].join(" "),
      }))),
    ];
    return (
      <div className="rp-docs" data-testid="page-docs">
        <DocsHeader home />
        <DocsHome entries={entries} copy={copyText} label={copyLabel} />
        <Footer />
      </div>
    );
  }

  return (
    <div className="rp-docs" data-testid="page-docs">
      <DocsHeader home={false} />
      <div className="dev-guide-heading"><h1 className="dev-width">Developer documentation</h1></div>
      <div className={currentEndpoint ? "rp-docs-layout has-examples" : "rp-docs-layout"}>
        <div className="rp-docs-index">
          <button type="button" className="rp-docs-index-toggle" aria-expanded={navigationOpen} aria-controls="rp-docs-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>
            Browse documentation <ChevronDown size={18} aria-hidden="true" />
          </button>
          <nav id="rp-docs-navigation" className={navigationOpen ? "rp-docs-nav is-open" : "rp-docs-nav"} aria-label="Documentation">
            <label className="rp-docs-search"><Search size={17} aria-hidden="true" />
              <input type="search" aria-label="Search documentation" placeholder="Search documentation" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
            </label>
            {sections.map(section => {
              const docs = filteredDocs.filter(doc => doc.section === section.id);
              return docs.length > 0 && (
                <div className="rp-docs-nav-group" key={section.id}>
                  <p>{section.title}</p>
                  {docs.map(doc => docLink(doc.id, doc.title, <doc.icon size={15} aria-hidden="true" />))}
                </div>
              );
            })}
            {filteredGroups.length > 0 && (
              <div className="rp-docs-nav-group">
                <p>API reference</p>
                {filteredGroups.map(group => {
                  const expanded = Boolean(query) || expandedGroups.has(group.id);
                  return (
                    <div key={group.id}>
                      <button type="button" className="rp-docs-group-toggle" aria-expanded={expanded} aria-controls={`rp-docs-group-${group.id}`} onClick={() => toggleGroup(group.id)}>
                        <group.icon size={15} aria-hidden="true" /><span>{group.title}</span>
                        {expanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                      </button>
                      <div className="rp-docs-endpoints" id={`rp-docs-group-${group.id}`} hidden={!expanded}>
                        {group.endpoints.map(endpoint => docLink(endpoint.id, endpoint.title, <span className="rp-docs-method" data-method={endpoint.method}>{endpoint.method}</span>))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!filteredDocs.length && !filteredGroups.length && <p className="rp-docs-empty" role="status">No matching documentation.</p>}
          </nav>
        </div>

        <main className="rp-docs-content">
          <div className="rp-docs-page-head">
            <div>
              {currentGroup && <p className="rp-docs-eyebrow">{currentGroup.title}</p>}
              <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
            </div>
            <button type="button" className="rp-docs-copy" onClick={() => copyText(window.location.href, "page")}>
              {copyFeedback?.id === "page" && copyFeedback.success ? <Check size={15} /> : <Copy size={15} />}
              {copyLabel("page", "Copy link")}
            </button>
          </div>
          {currentGeneralDoc?.content}
          {currentEndpoint && (
            <>
              <p className="rp-docs-summary">{currentEndpoint.description}</p>
              <div className="rp-docs-address">
                <span className="rp-docs-method" data-method={currentEndpoint.method}>{currentEndpoint.method}</span>
                <code>{currentEndpoint.path}</code>
                <button type="button" className="rp-docs-copy" onClick={() => copyText(new URL(currentEndpoint.path, window.location.origin).href, "endpoint")}>
                  {copyLabel("endpoint", "Copy URL")}
                </button>
              </div>
              <div className="rp-docs-auth">
                <h3>Authentication</h3>
                <p>Send your API key as <code>Authorization: Bearer &lt;token&gt;</code>.</p>
              </div>
              {!!currentEndpoint.parameters?.length && (
                <div className="rp-docs-parameters">
                  <h3>Parameters</h3>
                  <dl>
                    {currentEndpoint.parameters.map(param => (
                      <div key={param.name} className="rp-docs-parameter">
                        <dt><code>{param.name}</code><span>{param.type} · {param.location}{param.required ? " · required" : ""}</span></dt>
                        <dd>{param.description}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </>
          )}
          <details className="rp-docs-help" onToggle={event => setHelpOpen(event.currentTarget.open)}>
            <summary>Ask about the docs</summary>
            {helpOpen && <ArcAskBar mode="docs" className="rp-docs-assistant" />}
          </details>
          <div className="sr-only" role="status">{copyFeedback && (copyFeedback.success ? "Copied to clipboard" : "Clipboard unavailable")}</div>
        </main>
        {currentEndpoint && (
          <aside className="rp-docs-examples" aria-label="Request and response examples">
            <div className="rp-docs-code-card">
              <div className="rp-docs-code-head">
                <h3>Example request</h3>
                <select aria-label="Example language" value={currentEndpoint.codeExample[selectedLanguage] ? selectedLanguage : "javascript"}
                  onChange={event => setSelectedLanguage(event.target.value as Language)}>
                  {languages.filter(language => currentEndpoint.codeExample[language.id]).map(language =>
                    <option key={language.id} value={language.id}>{language.title}</option>
                  )}
                </select>
              </div>
              <pre tabIndex={0}><code>{codeExample}</code></pre>
              <button type="button" className="rp-docs-copy" onClick={() => copyText(codeExample ?? "", "request")}>{copyLabel("request", "Copy request")}</button>
            </div>
            <div className="rp-docs-code-card">
              <div className="rp-docs-code-head">
                <h3>Example response</h3>
                <span>{currentEndpoint.response.status}</span>
              </div>
              <pre tabIndex={0}><code>{response}</code></pre>
              <button type="button" className="rp-docs-copy" onClick={() => copyText(response ?? "", "response")}>{copyLabel("response", "Copy response")}</button>
            </div>
          </aside>
        )}
      </div>
      <Footer />
    </div>
  );
}
