import { sdk } from "@shared/sdk";

// One prompt a merchant pastes into Claude Code, Cursor, Codex or ChatGPT to add Railor Pay.
// It never contains the secret key: the merchant pastes that into .env themselves.
export const AI_SETUP_PROMPT = `Add Railor Pay stablecoin checkout (USDC/EURC) to this project.

Reference: https://pay.railor.xyz/llms-full.txt (read it before writing code).

1. Install the SDK for this project's server language:
   - Node.js: ${sdk.node.install}
   - Python: ${sdk.python.install}
2. Read the key from the RAILOR_PAY_SECRET_KEY environment variable on the server only.
   Add RAILOR_PAY_SECRET_KEY= to .env.example, make sure .env is git-ignored, and ask me to paste my pay_ key into .env myself.
   Never hardcode, log, commit or send the key to the browser.
3. Add a server route that creates a checkout for an order:
   - Node.js: import RailorPay from "railorpay"; const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);
     const payment = await pay.payments.create({ amount: "25.00", currency: "USDC", description: "Order #123", customerEmail });
   - Python: pay = railorpay.RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"]); payment = pay.payments.create(amount="25.00", currency="USDC", description="Order #123")
   Calculate the amount on the server. Save payment.id with the order, then redirect the buyer to payment.checkout_url.
   If this project sells fixed plans, create each plan once with pay.products.create({ name, price }), keep the product id in config,
   and start each sale with pay.products.checkout(productId, { idempotencyKey: orderId }).
4. Add a webhook route for Railor Pay events. Verify the x-arc-signature header (hex HMAC-SHA256 of the raw request body, using the webhook secret from RAILOR_PAY_WEBHOOK_SECRET) before parsing JSON.
   Then call pay.payments.retrieve(id) and mark the order paid only when status is "confirmed". Make the handler safe to run twice.
5. Keep test mode: a test key uses Arc Testnet, so no real money moves.
   When done, tell me how to run one test checkout end to end and where to add the webhook URL (https://pay.railor.xyz/developers/webhooks).

Change only what this integration needs.`;
