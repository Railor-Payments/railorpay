import assert from "node:assert/strict";
import test from "node:test";
import { verifyMessage } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { checkoutAmounts, checkoutAuthorizationMessage } from "../../shared/checkoutFee.js";
import { hasCheckoutTransfer, type CheckoutReceipt } from "./checkoutReceipt.js";
import { verifyCheckoutTransfers } from "./arcService.js";

const merchant = "0x" + "0c".repeat(20);
const payer = "0x" + "0f".repeat(20);
const hash = "0x" + "0a".repeat(32);
const token = "0x" + "06".repeat(20);
const transfer = { hash, token, payer, recipient: merchant, amount: BigInt(99_500_000) };
const receipt: CheckoutReceipt = {
  status: "0x1", transactionHash: hash, blockNumber: "0x80",
  logs: [{ address: token, topics: [
    "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
    "0x" + payer.slice(2).padStart(64, "0"),
    "0x" + merchant.slice(2).padStart(64, "0"),
  ], data: "0x" + transfer.amount.toString(16).padStart(64, "0") }],
};

test("calculates a 0.5% fee in exact token units", () => {
  assert.deepEqual(checkoutAmounts("100.000000"), { fee: "0.5", net: "99.5" });
  assert.deepEqual(checkoutAmounts("0.000001"), { fee: "0", net: "0.000001" });
  assert.deepEqual(checkoutAmounts("0.000100"), { fee: "0.000001", net: "0.000099" });
  assert.throws(() => checkoutAmounts("1e2"));
});

test("requires a successful transfer matching token, payer, receiver, hash and amount", () => {
  assert.equal(hasCheckoutTransfer(receipt, transfer), true);
  for (const different of [
    { token: merchant }, { payer: merchant }, { recipient: payer }, { amount: BigInt(1) }, { hash: token },
  ]) {
    assert.equal(hasCheckoutTransfer(receipt, { ...transfer, ...different }), false);
  }
  for (const status of ["0x0", "0x", ""]) assert.equal(hasCheckoutTransfer({ ...receipt, status }, transfer), false);
  assert.equal(hasCheckoutTransfer({ ...receipt, logs: [] }, transfer), false);
});

test("bound payer signature verifies for one checkout, chain, and transaction pair", async () => {
  const account = privateKeyToAccount(("0x" + "09".repeat(32)) as `0x${string}`);
  const feeHash = "0x" + "ba".repeat(32);
  const message = checkoutAuthorizationMessage("order-1", 5042002, hash, feeHash);
  const signature = await account.signMessage({ message });
  assert.equal(await verifyMessage({ address: account.address, message, signature }), true);
  for (const other of [
    checkoutAuthorizationMessage("order-2", 5042002, hash, feeHash),
    checkoutAuthorizationMessage("order-1", 5042, hash, feeHash),
    checkoutAuthorizationMessage("order-1", 5042002, hash),
  ]) {
    assert.equal(await verifyMessage({ address: account.address, message: other, signature }), false);
  }
});

test("checks network before receipts and distinguishes pending from mined", async t => {
  const methods: string[] = [];
  const chain = "0x" + (5042002).toString(16);
  let result: CheckoutReceipt | null = null;
  const mock = async (_url: unknown, init?: RequestInit) => {
    const { method } = JSON.parse(String(init?.body));
    methods.push(method);
    return Response.json({ result: method === "eth_chainId" ? chain :
      method === "eth_getTransactionReceipt" ? result : { timestamp: "0x67500000" } });
  };
  t.mock.method(globalThis, "fetch", mock);
  assert.deepEqual(await verifyCheckoutTransfers(Number(chain), [transfer]), [{ state: "pending" }]);
  result = receipt;
  assert.deepEqual(await verifyCheckoutTransfers(Number(chain), [transfer]),
    [{ state: "verified", timestamp: new Date(Number("0x67500000") * 1000) }]);
  methods.length = 0;
  await assert.rejects(verifyCheckoutTransfers(8453, [transfer]), /wrong chain/);
  assert.deepEqual(methods, ["eth_chainId"]);
});

test("Base waits for six blocks including the receipt block and matches the canonical hash", async t => {
  let head="0x84", blockHash="0x123";
  t.mock.method(globalThis,"fetch",async (_url:unknown, init?:RequestInit)=>{
    const {method}=JSON.parse(String(init?.body));
    const result=method==="eth_chainId"?"0x2105":method==="eth_blockNumber"?head:
      method==="eth_getTransactionReceipt"?{...receipt,blockHash}:{hash:"0x123",timestamp:"0x67500000"};
    return Response.json({result});
  });
  assert.equal((await verifyCheckoutTransfers(8453,[transfer]))[0].state,"pending");
  head="0x85";
  assert.equal((await verifyCheckoutTransfers(8453,[transfer]))[0].state,"verified");
  blockHash="0x456";
  assert.equal((await verifyCheckoutTransfers(8453,[transfer]))[0].state,"pending");
});
