export const demos = [
  { id: "payment-link", title: "Share a payment link", steps: ["Set the amount", "Share the link", "Open checkout"], result: "Checkout opened" },
  { id: "wallet-checkout", title: "Pay with a wallet", steps: ["Connect wallet", "Approve the transfer", "Verify on Arc"], result: "Payment confirmed" },
  { id: "qr-payment", title: "Scan to pay", steps: ["Display your QR", "Customer scans", "Open hosted checkout"], result: "Checkout opened" },
  { id: "invoice", title: "Send an invoice", steps: ["Add the line item", "Send invoice", "Review payment status"], result: "Invoice tracked" },
  { id: "fees", title: "See what arrives", steps: ["100.00 USDC payment", "0.50 USDC fee", "99.50 USDC proceeds"], result: "99.50 USDC received" },
  { id: "api", title: "Create checkout by API", steps: ["Create a payment", "Get checkout_url", "Redirect to checkout"], result: "Hosted checkout ready" },
  { id: "webhooks", title: "Reconcile a payment", steps: ["Receive signed event", "Read back payment status", "Update your records"], result: "Payment recorded" },
];
