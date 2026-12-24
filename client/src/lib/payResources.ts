// Public copy for HTML, the reading view and the downloadable Markdown.
export type PayResource = {
  path: string;
  title: string;
  description: string;
  sections: { heading: string; paragraphs: string[] }[];
  links: { label: string; href: string }[];
};

export const feeToolPath = "/tools/payment-fee-calculator";
export const resourcesReviewed = "2026-12-17";

const section = (heading: string, ...paragraphs: string[]) => ({ heading, paragraphs });
const link = (label: string, href: string) => ({ label, href });
const pricing = link("Railor Pay pricing", "/pricing");
const calculator = link("Calculate payment fees", feeToolPath);
const firstOrder = link("Create a test checkout", "/docs#introduction");
const verify = link("Verify a webhook signature", "/docs#verify-webhook");
const networks = link("Railor Pay settlement routes", "/docs#payouts-balances");
const cctp = link("Circle CCTP documentation", "https://developers.circle.com/cctp");
const arc = link("Connect to Arc Testnet", "https://docs.arc.io/arc/references/connect-to-arc");
const test = "Use test assets to evaluate Railor Pay. Live acceptance depends on business verification and which networks your workspace has enabled.";

function comparison(slug: string, name: string, description: string, example: string, workflow: string, selection: string, sources: PayResource["links"]): PayResource {
  return {
    path: "/compare/" + slug,
    title: "Railor Pay vs " + name,
    description,
    sections: [
      section("What would a $1,000 order cost?", example,
        "This example assumes a USD-equivalent subtotal, no surcharge and a merchant-paid processing fee. It excludes network costs, currency conversion, bridge fees and negotiated discounts."),
      section("Where does the money go?", workflow,
        "With Railor Pay, a customer approves a stablecoin payment in their wallet. The customer sees one total. The merchant sees their share and the processing fee in the dashboard. The receiving wallet and network determine where the merchant share arrives."),
      section("Which setup fits your business?", selection, test),
    ],
    links: [...sources, pricing, calculator],
  };
}

export const payResources: PayResource[] = [
  comparison("nowpayments", "NOWPayments",
    "Railor Pay charges 0.5% for stablecoin checkout. NOWPayments lists 1% without exchange and 1.5% for several other payment types, including payments with exchange.",
    "Railor Pay deducts $5, leaving $995. At the standard NOWPayments rate without exchange, the service fee is $10 and the balance is $990. At 1.5%, the fee is $15 and the balance is $985.",
    "NOWPayments can forward proceeds to your payout wallet. With automatic forwarding, the incoming payment and the onward transfer can each incur a network charge.",
    "Check what customers hold and what your business wants to receive. NOWPayments supports many currencies and an exchange option. If both sides already use USDC on the same supported network, compare the single-currency fee and the total network cost.",
    [link("NOWPayments pricing", "https://nowpayments.io/pricing"),
     link("NOWPayments service and network fees", "https://nowpayments.io/help/about-nowpayments/about/what-are-your-fees")]),
  comparison("bitpay", "BitPay",
    "Railor Pay charges 0.5% with no fixed processing fee. BitPay lists 2% plus $0.25 per transaction for monthly volume under $500,000. Larger volumes qualify for lower published rates.",
    "Below $500,000 in monthly volume, a $1,000 BitPay invoice costs $20.25 to process, leaving $979.75. Railor Pay costs $5, leaving $995. For a $10 invoice, the same assumptions give fees of $0.45 and $0.05 respectively.",
    "BitPay offers merchant settlement in supported local currencies or crypto. If you settle to a bank account, ask about your currency, transfer timing and the minimum payout for that account.",
    "BitPay lists 1.5% plus $0.25 from $500,000 to under $1 million per month and 1% plus $0.25 from $1 million. Higher fees can apply for high-risk industries. Compare the rate for your own volume and include any cost of converting wallet receipts to bank deposits.",
    [link("BitPay volume tiers", "https://www.bitpay.com/pricing"),
     link("BitPay settlement terms", "https://www.bitpay.com/inc/legal/terms-of-use")]),
  comparison("coinbase-commerce", "Coinbase Commerce",
    "Coinbase set March 31, 2026 as the Commerce transition deadline. For a new integration, compare Railor Pay with Coinbase Business. The former Commerce rate may differ from your current terms.",
    "Coinbase’s transition guide lists 1% for migrating merchants. That would cost $10 and leave $990. Railor Pay’s 0.5% costs $5 and leaves $995. New Coinbase Business customers should check their own account for a current quote.",
    "Coinbase Business offers a custodial account with payment and bank withdrawal features for eligible businesses. Review regional availability, account requirements and how you plan to move proceeds into your bank.",
    "If you previously used Commerce, map payment identifiers, checkout links and webhook events to your replacement service. Keep historical orders tied to their original payment system so refunds and support requests remain traceable.",
    [link("Coinbase Commerce transition terms", "https://help.coinbase.com/en/transitioning-from-coinbase-commerce-to-coinbase-business"),
     link("Current Coinbase Business payments", "https://www.coinbase.com/business/payments")]),
  comparison("coingate", "CoinGate",
    "CoinGate’s Standard plan lists a 1% payment processing fee and weekly settlements. Railor Pay charges 0.5% for a hosted stablecoin checkout that pays the merchant’s receiving wallet.",
    "The CoinGate Standard processing fee is $10, leaving $990. Railor Pay charges $5 and leaves $995. A custom enterprise agreement may change the comparison.",
    "CoinGate supports settlement in a choice of currencies. Review its conversion rates, settlement schedule and minimum withdrawal for the currency you actually need.",
    "If your accounts team works from weekly bank deposits, check the projected bank balance after conversion. If your expenses are already in stablecoins, compare how quickly you can reconcile a wallet receipt with an order.",
    [link("CoinGate plans and settlement schedule", "https://coingate.com/pricing"),
     link("CoinGate merchant fees", "https://support.coingate.com/hc/en-us/articles/4402499595794-What-fees-do-I-have-to-pay-when-I-use-CoinGate-services")]),
  comparison("coinpayments", "CoinPayments",
    "CoinPayments lists a 1% payment fee for USDC, including Base. Railor Pay charges 0.5% on its supported stablecoin checkouts. Compare the same token and network on both services.",
    "For a 1,000 USDC invoice, CoinPayments’ published USDC fee is 10 USDC and the balance is 990 USDC. Railor Pay charges 5 USDC and leaves 995 USDC.",
    "CoinPayments lists available networks and payment fees by asset. Check whether you use the current platform or a legacy account. A fee shown for a different coin or a legacy plan may not apply to your USDC payment.",
    "Start with the chains your customers use most. For USDC on Base, confirm support on both sides, then check whether either side must bridge, withdraw or convert funds before using them.",
    [link("CoinPayments asset and network fees", "https://www.coinpayments.net/coins-fees"),
     link("CoinPayments legacy fee schedule", "https://legacy.coinpayments.net/v2-fees")]),
  comparison("cryptomus", "Cryptomus",
    "Cryptomus lists a 2% commission for new users with negotiated rates as low as 0.4%. Railor Pay uses a flat 0.5% processing fee. The lower cost depends on the rate you qualify for.",
    "A new Cryptomus account at 2% pays $20 and keeps $980. At a negotiated 0.4%, that becomes $4 and $996. Railor Pay charges $5 and leaves $995.",
    "Cryptomus supports payouts from a business wallet. Review the payout route and any additional cost of getting funds to your intended address.",
    "Ask Cryptomus for a written rate for your expected monthly volume. A 0.4% agreement would save $1 per $1,000 in processing compared with Railor Pay, before any difference in payout or network costs.",
    [link("Cryptomus payment gateway fees", "https://cryptomus.com/fees/payment"),
     link("Cryptomus payout documentation", "https://doc.cryptomus.com/merchant-api/payouts/creating-payout")]),
  {
    path: "/guides/accept-usdc-payments",
    title: "How to accept USDC payments",
    description: "Use a payment link for a single order or create a hosted checkout from your server. In both cases, choose the receiving network first and confirm the payment before delivering the order.",
    sections: [
      section("Choose where USDC should arrive",
        "Open Receiving wallets in your merchant settings. Set up a compatible address and check the network in your workspace. Railor Pay supports USDC routes for Arc, Base and Solana, subject to availability. A Solana destination needs a Solana address.",
        "For an initial test, use Arc Testnet with a test wallet. " + test),
      section("Send a link or integrate the API",
        "For a one-off sale, create a payment link in test mode, choose USDC and enter the amount. Open the hosted checkout as a customer and check the order details.",
        "For a store, create the payment on your server and keep its ID with the order. Send the returned checkout URL to the customer. Keep your secret key on the server."),
      section("Reconcile a 100 USDC sale",
        "At 0.5%, a 100 USDC subtotal splits into a 0.50 USDC processing fee and 99.50 USDC for your wallet. Budget for network charges separately.",
        "Check the confirmed payment against the order ID, currency, amount, mode, destination and chain. Use a verified webhook or retrieve the payment on your server. A customer’s screenshot alone cannot confirm receipt."),
    ],
    links: [firstOrder, link("Payment links and QR codes", "/docs#one-time-payments"), networks],
  },
  {
    path: "/guides/stablecoin-checkout",
    title: "Build a hosted stablecoin checkout",
    description: "Your server creates an order, your customer approves a transfer and your server verifies the result. Railor Pay hosts the payment page and returns a payment ID for reconciliation.",
    sections: [
      section("Create the order once",
        "Calculate the subtotal from your own catalog. Choose the token and receiving network, then create a payment with a test key. Persist the payment ID and checkout URL before redirecting the customer.",
        "Use the same idempotency key when retrying the same request. If the price or network changes, start a new checkout and keep the original order history."),
      section("Handle a return from the wallet",
        "A transfer can be pending when the customer returns. Show a pending state and retrieve the original payment before asking for another transfer. Some EVM checkouts include separate fee and merchant transfers."),
      section("Release the order exactly once",
        "Verify the x-arc-signature header against the raw request bytes with the subscription secret and HMAC-SHA256. Retrieve the payment server-side and match the confirmed result to your expected order and network.",
        "Record fulfillment against a unique payment ID. If the webhook arrives twice, return success for the repeat delivery without shipping again. Test a duplicate delivery and a delayed confirmation before launch."),
    ],
    links: [link("Create a payment", "/docs#create-payment"), verify, link("Retrieve a payment", "/docs#get-payment")],
  },
  {
    path: "/guides/arc-payments",
    title: "Test stablecoin payments on Arc",
    description: "Railor Pay supports USDC and EURC checkout routes on Arc. Use Arc Testnet to check your wallet, payment records and delivery logic before requesting live access.",
    sections: [
      section("Prepare the test environment",
        "Use the network settings published by Arc. The Arc Testnet chain ID is 5042002. Choose a compatible receiving wallet and fund a separate test payer wallet with test tokens. Keep enough test USDC available for gas even when paying in EURC."),
      section("Match the route to the invoice",
        "Create a test order in USDC or EURC and select Arc. Check that the wallet displays the expected network, recipient and amount before approving. A USDC balance on Base cannot pay an Arc order directly."),
      section("Confirm the result",
        "Retrieve the payment and check its status, transaction references and network. Compare the merchant receipt with the expected net amount. A 200 EURC subtotal at 0.5% gives 199 EURC to the merchant before separate network costs.",
        "Testnet transactions have no commercial value. " + test),
    ],
    links: [arc, firstOrder, link("Moving USDC between networks", "/guides/cctp-settlement")],
  },
  {
    path: "/guides/cctp-settlement",
    title: "How CCTP fits into USDC checkout",
    description: "Circle’s Cross-Chain Transfer Protocol moves USDC between supported networks. A bridge to the buyer’s own wallet funds that wallet. The merchant still needs a confirmed checkout payment.",
    sections: [
      section("Check the destination first",
        "If a checkout requests USDC on Arc and the buyer already has enough USDC there, the buyer can pay directly. If the funds are on another chain, inspect the available bridge routes, destination address, costs and estimated arrival time."),
      section("Follow the transfer between networks",
        "For supported USDC routes, Circle CCTP burns USDC on the source network. After attestation, USDC can be minted on the destination network. Network finality, fees and route availability vary.",
        "For example, a buyer starting on Base may fund their wallet on Arc when the route is available. The transfer must leave enough to cover the order and any gas needed to finish checkout. CCTP does not exchange USDT for USDC."),
      section("Keep the two receipts separate",
        "Record the bridge reference, then return to the original checkout to pay the merchant. If the bridge appears pending, check the destination balance and transfer status before retrying. Fulfill the order only after confirming the merchant payment."),
    ],
    links: [cctp, networks, link("Troubleshoot a pending order", "/docs#transaction-failures")],
  },
  {
    path: "/guides/crypto-payment-gateway-fees",
    title: "How to compare crypto gateway fees",
    description: "Start with the percentage and fixed fee per order. Add the network, exchange, bridge and withdrawal costs your business actually pays, then compare the final balances in the same currency.",
    sections: [
      section("Separate the fees",
        "Gateway processing fees pay for the checkout service. Network charges pay for transfers. If your customer bridges first, that can add another cost. Identify who pays each charge before subtracting it from merchant proceeds."),
      section("Account for order size",
        "At 0.5%, one 1,000 USDC order costs 5 USDC in processing. One hundred 10 USDC orders also cost 5 USDC. A provider charging an additional 0.25 USDC per order would add 0.25 USDC in the first case and 25 USDC in the second."),
      section("Compare actual monthly proceeds",
        "Divide the total costs your business bears by gross receipts to find the effective fee rate. For 10,000 USDC in sales, 50 USDC in processing plus 20 USDC in other merchant costs would mean an effective rate of 0.7%.",
        "Use the volume tier and contract that apply to your account. If you convert to local currency, compare the final amount received using quotes taken at the same time."),
    ],
    links: [pricing, calculator, link("Compare providers with Railor", "https://www.railor.xyz/prices")],
  },
  {
    path: feeToolPath,
    title: "Payment fee calculator",
    description: "Estimate your Railor Pay processing fee and net receipts for a single payment or a month of orders in USDC or EURC.",
    sections: [
      section("How the calculation works",
        "Multiply each payment subtotal by 0.5% and round the fee to six decimal places. Subtract that amount from the subtotal to get the merchant share. Monthly totals assume identical orders and use the rounded per-order fee."),
      section("What do you keep on 10,000 USDC?",
        "One 10,000 USDC order costs 50 USDC in processing and leaves 9,950 USDC. One hundred 100 USDC payments also leave 9,950 USDC at this rate.",
        "This estimate excludes network, bridge, exchange and withdrawal costs, refunds, taxes and any additional merchant surcharge. USDC and EURC amounts are expressed in the selected token with no currency conversion."),
    ],
    links: [pricing, link("How to compare gateway fees", "/guides/crypto-payment-gateway-fees"), networks],
  },
];
