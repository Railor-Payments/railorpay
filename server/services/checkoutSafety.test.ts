import assert from "node:assert/strict";
import test from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { checkoutAuthorizationMessage, checkoutIntentMessage } from "../../shared/checkoutFee.js";
import { signedByPayer } from "./payerSignature.js";
import { publicPayment } from "./publicPayment.js";

const payer = privateKeyToAccount(`0x${"11".repeat(32)}`);

test("a payer signature only counts for its own order, network and wallet", async () => {
  const intent = (id: string, chain: number, wallet = payer.address as string) => checkoutIntentMessage(id, chain, wallet);
  assert.notEqual(intent("a", 8453), intent("b", 8453));
  assert.notEqual(intent("a", 8453), intent("a", 84532));
  assert.notEqual(intent("a", 8453), intent("a", 8453, "0x" + "2".repeat(40)));
  const signature = await payer.signMessage({ message: intent("a", 8453) });
  assert.equal(await signedByPayer(8453, payer.address, [intent("a", 8453)], signature), true);
  const older = checkoutAuthorizationMessage("a", 8453, "0x" + "3".repeat(64), undefined);
  assert.equal(await signedByPayer(8453, payer.address, [intent("a", 8453), older], await payer.signMessage({ message: older })), true);
});

test("someone with only the checkout link does not see private details", () => {
  const view = JSON.stringify(publicPayment({
    id: "p", amount: "1", currency: "USDC", status: "confirmed", merchantId: "private-merchant", merchantWallet: "0xabc",
    customerEmail: "private@example.test", payerWallet: "0xprivatepayer", idempotencyKey: "private-key",
    metadata: JSON.stringify({ internalNote: "private-note" }), createdAt: new Date(0), updatedAt: new Date(0),
  } as unknown as Parameters<typeof publicPayment>[0]));
  assert.ok(view.includes('"id":"p"'));
  for (const secret of ["private-merchant", "private@example.test", "0xprivatepayer", "private-key", "private-note"]) assert.ok(!view.includes(secret), secret);
});
