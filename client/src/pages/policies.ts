type Policy = {
  title: string;
  summary: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
};

export const policies = {
  privacy: {
    title: "Privacy Policy",
    summary: "How Railor Pay handles information when you run a store, pay an invoice or visit pay.railor.xyz, and what you can control.",
    sections: [
      {
        id: "scope",
        title: "Who this policy covers",
        paragraphs: [
          "This policy covers Railor Pay’s website, merchant workspace, hosted checkout, developer tools and support. It applies even if you open a payment link without creating an account. Railor’s separate research and comparison service has its own privacy policy.",
          "Railor Pay manages information for sign-in, security, service operations and support. When a merchant uses our tools to manage customers, issue invoices or send receipts, we also handle information on that merchant’s behalf. The merchant decides what to sell and how to use its own order records. Check its privacy notice for details.",
        ],
      },
      {
        id: "account",
        title: "Information you give us",
        paragraphs: [
          "When you sign in, we use the details needed for your chosen method. These can include your email, name, password verification record, public wallet address or a signed challenge. If you choose Google or GitHub, we receive a verified email and may receive a display name from the provider.",
          "A merchant can supply a business name, logo, contact details, country, postal address, business type and receiving wallets. We also keep workspace settings, invitations, plan details, product listings, API key records and webhook settings. Some details, such as the merchant’s name and support address, can appear on a checkout page.",
          "When you contact us, we receive the details you enter and your message. Keep private keys, wallet recovery phrases, passwords and one-time codes out of support requests.",
        ],
      },
      {
        id: "orders",
        title: "Information about a payment",
        paragraphs: [
          "A merchant can send us your name, email, invoice number, purchase description, amount, due date and order references. This can happen before you open a checkout. Ask the merchant about the source of information on an unexpected invoice.",
          "During checkout we can receive wallet addresses, signatures, asset and network choices, fees, transaction identifiers, timestamps and payment status. We compare the order with network receipts to check the destination and amount and to prevent the same transfer from being counted twice.",
          "We keep related records such as payment attempts, settlement routes, refunds, subscriptions, notifications and delivery logs. A merchant can see payment details in its workspace and receive updates through an API or a webhook, which sends an event to a server the merchant chooses.",
        ],
      },
      {
        id: "public-records",
        title: "What anyone can see",
        paragraphs: [
          "A blockchain is a public record. A transfer can reveal the sending and receiving addresses, amount, token, time and transaction identifier. Some transactions include a memo or order reference. Someone who knows your address may be able to connect the payment with your other activity.",
          "Railor Pay cannot erase or rewrite confirmed transactions. Closing an account or removing an invoice from a workspace does not remove the public record. Avoid putting personal information into public transaction fields.",
          "Anyone who receives a shared checkout link, QR code or public proof link may be able to read the details it displays. Share these links only with the intended recipients.",
        ],
      },
      {
        id: "browser",
        title: "Cookies, device data and local storage",
        paragraphs: [
          "The sign-in cookie identifies your server session and has a seven-day lifetime. The sidebar can save its open or closed state in a separate cookie for seven days. Blocking cookies can prevent sign-in.",
          "Your browser can remember the selected mode, wallet connection and checkout progress. For example, it can store transfer references and a confirmation signature to help resume an interrupted order. Before clearing site data, save any pending transaction identifiers. Clearing the browser does not cancel a transfer.",
          "For visits from AI assistants we use a recognized referring site or campaign label and a daily one-way code based on IP address and browser to estimate same-day signups. These records contain the assistant name and whether a signup followed. They use no tracking cookie and are excluded from reports after 90 days. We remove older records on the next cleanup run. Do Not Track and Global Privacy Control disable this measurement.",
          "Our systems can log an IP address, browser information, request path, time, status, response duration and error details. We use these to detect abuse, investigate failed requests and measure reliability. Where enabled, Vercel Web Analytics and Speed Insights receive page and performance data, such as the route visited and how quickly it loaded.",
        ],
      },
      {
        id: "purposes",
        title: "How and why we use information",
        paragraphs: [
          "We use account and payment information to provide requested features, including account access, order verification, receipts, reports and support. Where we have a contract with you, we use information necessary to perform that contract or take steps you request before entering it.",
          "We also use records to protect accounts, diagnose problems, prevent duplicate payments and resolve disputes. Where applicable, we rely on legitimate interests in operating a secure, reliable service, balanced against your rights. We may need to keep or disclose records to comply with a legal obligation.",
          "Where consent is required for a particular use, you can withdraw it for future processing. Some functions depend on specific data. For example, without a wallet address we cannot match a wallet transfer to its payer.",
        ],
      },
      {
        id: "recipients",
        title: "Who receives information",
        paragraphs: [
          "Hosting, database and email providers help us run the service. For example, Resend can deliver sign-in codes and contact messages. If you use the optional AI assistant, your question and documentation context go to Google Gemini to generate an answer. Remove customer details and credentials before submitting a question or error report.",
          "Wallet apps, connection services, blockchain nodes and bridge providers such as Circle can receive addresses, transaction instructions and connection data needed for your chosen route. External swaps and wallet services have their own privacy practices.",
          "We may disclose relevant records when legally required or when necessary to investigate suspected misuse or defend a claim. Providers and merchants can operate in countries with different privacy laws. For details about the recipients, processing locations or transfer safeguards relevant to your account, contact us.",
        ],
      },
      {
        id: "retention",
        title: "How long information stays",
        paragraphs: [
          "A wallet sign-in challenge expires after five minutes and an email sign-in code after ten minutes. These limits control when a credential can be used. Session records can last longer.",
          "Workspace data supports ongoing account access, order history and reporting. Retention after account closure depends on outstanding payments, refund requests, security investigations, disputes and applicable recordkeeping duties. There is no single deletion period for every record.",
          "Some records remain with merchants or providers under their own policies. Browser storage may persist until the app or you clear it. Public blockchain records can remain available indefinitely.",
        ],
      },
      {
        id: "choices",
        title: "Your choices and privacy rights",
        paragraphs: [
          "You can change business information in the workspace, remove unused integrations and manage site data in your browser. Disconnecting a wallet ends a connection but does not revoke existing token approvals. Review those separately in your wallet.",
          "Depending on where you live, you may have rights to access, correct, delete or receive a portable copy of your information, restrict or object to a use, withdraw consent or complain to a data protection authority. For a merchant’s customer list or order records, contact the merchant first. We can help identify which records Railor Pay handles.",
          "Email support@railor.xyz with your request and the account email or order reference needed to find the record. We may need to verify your identity or authority before sharing or changing information. If you believe a child has shared personal information with us improperly, use the same address to report it.",
        ],
      },
      {
        id: "updates",
        title: "Changes and questions",
        paragraphs: [
          "We update this notice as products, providers and data practices change. Check the date on this page for the current version. For questions about how Railor Pay handles your data, write to support@railor.xyz.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    summary: "What to expect from Railor Pay, what merchants and customers are responsible for, and how fees and wallet transfers work.",
    sections: [
      {
        id: "agreement",
        title: "Using Railor Pay",
        paragraphs: [
          "These terms apply when you use Railor Pay at pay.railor.xyz, open a hosted checkout, manage a merchant account or integrate our API. By using these services, you agree to these terms. If you disagree, do not use the service.",
          "You must be legally able to enter this agreement and permitted to use the service where you are. If you act for a business, you must have authority to accept these terms on its behalf. In that case, “you” includes that business.",
        ],
      },
      {
        id: "service",
        title: "What we provide",
        paragraphs: [
          "Railor Pay provides software for creating payment links, issuing invoices, checking stablecoin transfers and tracking orders. For a purchase from a merchant, your sales agreement is with that merchant. The merchant sets the price, delivers the purchase and handles returns.",
          "The hosted checkout asks you to approve transactions in your wallet. Railor Pay cannot recover your wallet or use a support request to reverse a confirmed transfer. A payment status describes the transfer checks performed by the service. It does not certify the seller or the quality of a purchase.",
        ],
      },
      {
        id: "access",
        title: "Account and wallet security",
        paragraphs: [
          "Keep your account information accurate and protect your email, passwords, wallet, sign-in codes and API credentials. Only link wallets you control or are authorized to use. Read each wallet request before signing. A sign-in challenge verifies wallet control. A transfer or token approval can move funds or give spending permission.",
          "If you suspect unauthorized access, stop using the affected credentials, revoke exposed keys and contact support@railor.xyz promptly. For a compromised wallet, also follow your wallet provider’s recovery instructions.",
        ],
      },
      {
        id: "checkout",
        title: "Before approving a payment",
        paragraphs: [
          "Check the merchant, order, token, network, recipient, total and fees in both the checkout and your wallet. If anything differs, stop. A compatible-looking address on another network may not be accessible to the intended recipient.",
          "Test mode uses test assets. A simulated or test payment does not settle a real purchase. Live mode uses real assets. Availability depends on the merchant, network, configuration and verification status.",
          "Some checkouts require a processing fee transfer, a merchant transfer and a signature linking them to the order. One step may succeed even if another fails. If checkout is interrupted, review the transaction history and reopen the original order before sending more funds.",
        ],
      },
      {
        id: "routes",
        title: "Networks and cross-chain funding",
        paragraphs: [
          "The merchant selects a settlement destination. Supported configurations include USDC or EURC on Arc and USDC on Base or Solana. Use the exact asset and destination shown on your order. A token with a similar name may be incompatible.",
          "You may be able to fund a wallet on another network through Circle’s Cross-Chain Transfer Protocol (CCTP) or use a separate swap service. A completed bridge or swap only funds the destination wallet. You still need to complete payment to the merchant.",
          "Wallets, issuers, bridges and networks have their own rules and risks. Network congestion, token restrictions, price changes, contract failures and delays may affect completion or the value you receive. Estimates of timing and cost can change before confirmation.",
        ],
      },
      {
        id: "fees",
        title: "Fees and paid features",
        paragraphs: [
          "Railor Pay’s standard processing fee is 0.5% of the payment subtotal, rounded to six decimal places. On a 100 USDC subtotal with no other charges, 0.50 USDC goes to Railor Pay and 99.50 USDC goes to the merchant.",
          "A merchant may add a separate charge where permitted. Network, swap and bridge costs are separate from the processing fee. Check the total and keep enough of the network’s fee asset available. A network may charge for an unsuccessful transaction.",
          "For an optional paid plan, review the price, term and renewal conditions shown before purchase. Cancel an active Premium plan in your workspace. Cancellation and refund requests are separate actions. See the Refund Policy for billing questions.",
        ],
      },
      {
        id: "merchants",
        title: "Your responsibilities as a merchant",
        paragraphs: [
          "Describe your business, prices, charges, delivery conditions and return policy accurately. Provide a working support channel and keep your receiving wallet details current. Comply with the rules that apply to your business, including taxes, consumer protection, data protection and restrictions on trade.",
          "Only submit customer information you are authorized to use. Explain your use of Railor Pay to customers. Keep sensitive information out of payment descriptions, metadata and public links.",
          "Verify the order, amount, asset, network and confirmed payment status on the server before delivering goods. A screenshot, redirect or submitted transaction identifier alone is insufficient. Reconcile partial or duplicate transfers before fulfilling an order again.",
        ],
      },
      {
        id: "developers",
        title: "Integrations and your content",
        paragraphs: [
          "Keep secret keys on your server, limit their permissions and separate test and live credentials. Verify webhook signatures and guard against processing the same event twice. Respect request limits and test changes before enabling live payments.",
          "You retain rights in the content you submit. You give Railor Pay permission to store, format, transmit and display it as needed to provide the features you choose, such as showing a logo on checkout or emailing an invoice. You must have the rights needed to give that permission.",
          "Railor Pay and its licensors retain rights in the service, brand and documentation. You may use them to operate an authorized integration under these terms. Separate licenses apply to software distributed under its own license.",
        ],
      },
      {
        id: "restrictions",
        title: "Prohibited activity",
        paragraphs: [
          "Do not use Railor Pay for fraud, unlawful sales, money laundering, sanctions evasion or unauthorized transfers. Do not impersonate a merchant, misrepresent an order, forge a payment confirmation or use another person’s credentials without permission.",
          "Do not interfere with the service, bypass access controls or misuse customer information. Report suspected abuse with the relevant public reference to support@railor.xyz.",
        ],
      },
      {
        id: "closure",
        title: "Service changes and ending access",
        paragraphs: [
          "We may change features, pause an unavailable route or restrict access to address misuse, security risks or legal requirements. Network and provider outages can interrupt service. Keep independent copies of the records you need.",
          "You can stop using the service and contact support to request account closure. First disable active integrations, review outstanding orders and cancel paid services. Closing an account does not reverse transfers or settle outstanding obligations to customers.",
        ],
      },
      {
        id: "disputes",
        title: "Problems, liability and changes",
        paragraphs: [
          "We cannot guarantee uninterrupted access, a stable token price, a particular settlement time or a merchant’s performance. To the extent permitted by law, we are not responsible for losses caused by an incorrect address you supply, a compromised personal wallet or an independent network failure outside our control. Nothing in these terms limits rights or liability that the law does not allow us to exclude.",
          "Contact the merchant about a purchase. For a dispute about Railor Pay’s service, email support@railor.xyz with the account or payment reference and the outcome you are seeking. You retain any right to use a regulator, court or other dispute process available under applicable law.",
          "We may revise these terms as the service changes. The date on this page identifies the current version. Where required, changes are subject to additional notice or agreement.",
        ],
      },
    ],
  },
  refunds: {
    title: "Refund Policy",
    summary: "Who to contact about a purchase, how to check an interrupted transfer and how to request a review of a Railor Pay charge.",
    sections: [
      {
        id: "purchases",
        title: "Returning a purchase",
        paragraphs: [
          "Contact the seller using the support details on the checkout, invoice or order confirmation. The merchant handles cancellations, missing deliveries, product issues and returns under its sale terms and applicable law. Explain the problem and whether you are asking for a replacement, a full refund or a partial refund.",
          "If you cannot identify the merchant or believe a link is fraudulent, contact support@railor.xyz with the payment reference. Railor Pay can investigate the checkout record but cannot debit a merchant’s wallet to force a refund.",
        ],
      },
      {
        id: "interrupted",
        title: "A payment looks incomplete or duplicated",
        paragraphs: [
          "Before retrying, check your wallet history on the correct network. Keep the transaction identifiers for the fee, merchant transfer and any bridge or swap. Reopen the original checkout in the same browser with the same wallet. A new scan of a reusable merchant QR code can create a different order.",
          "If only the fee went through, check whether the original checkout offers a way to continue. If the merchant transfer succeeded but the page still says pending, do not send a second payment. Contact support with the order and transfer references.",
          "If two merchant transfers succeeded, send both references to the merchant for reconciliation. For duplicate processing fees, contact Railor Pay directly. A completed bridge without a merchant transfer may mean the tokens are still in your destination wallet.",
        ],
      },
      {
        id: "return-transfer",
        title: "How funds come back",
        paragraphs: [
          "A blockchain refund is a separate transfer. Agree on the amount, token, network and receiving address with the merchant through a trusted channel. Always check that your wallet or exchange accepts that asset on that network.",
          "A refund request or pending record alone does not move funds. The merchant must authorize a return transfer. Ask for its transaction identifier and verify the amount and destination in your wallet or a network explorer. Timing depends on merchant review, network confirmation and any receiving provider.",
        ],
      },
      {
        id: "costs",
        title: "Fees and incorrect transfers",
        paragraphs: [
          "A merchant refund does not automatically return a separate Railor Pay processing fee. Contact us for a review of a disputed fee. Network charges and independent bridge or swap costs are controlled by those providers. A return transfer may also require a network fee.",
          "For a wrong address, unsupported asset or wrong network, contact the receiving party or wallet provider promptly. Recovery may be impossible. Never share a recovery phrase or pay an unsolicited recovery fee.",
        ],
      },
      {
        id: "billing",
        title: "Railor Pay plan charges",
        paragraphs: [
          "For an active Premium plan, cancellation keeps access through the current paid period. It does not by itself issue a refund. If you were charged twice, paid for access you did not receive or want to discuss another billing issue, request a review at support@railor.xyz.",
          "Include your account email, plan, date, amount, payment reference and a short explanation. For a subscription sold by another merchant, contact that merchant to cancel future orders or request a refund.",
        ],
      },
      {
        id: "request",
        title: "What to send support",
        paragraphs: [
          "Email support@railor.xyz with the order or invoice number, date, amount, token, network and relevant public transaction identifiers. Explain which step failed and what you expected. Remove unrelated personal information from screenshots. Do not send passwords, wallet keys, sign-in codes or recovery phrases.",
          "A review may require additional information to confirm the order and the person making the request. This policy does not limit mandatory consumer rights, including any cancellation or refund rights that apply where you live.",
        ],
      },
    ],
  },
} satisfies Record<"privacy" | "terms" | "refunds", Policy>;
