import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { registerSolanaRoutes } from "../routes/solana.js";
import { solanaRequest } from "./solanaRpc.js";
import { solanaReady } from "./solanaReceipt.js";

const listen = (server: ReturnType<typeof createServer>) => new Promise<number>(resolve =>
  server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)));

test("only the calls checkout needs are accepted", () => {
  assert.ok(solanaRequest({ jsonrpc: "2.0", id: "1", method: "getLatestBlockhash", params: [] }));
  assert.equal(solanaRequest({ method: "getProgramAccounts", params: [] }), null);
  assert.equal(solanaRequest([{ method: "getBalance", params: [] }]), null);
  assert.equal(solanaRequest({ method: "getBalance", params: {} }), null);
  assert.equal(solanaRequest({ method: "sendTransaction", params: ["x".repeat(9000)] }), null);
  assert.equal(solanaRequest(null), null);
});

test("Solana is offered only with a provider and a valid fee wallet", () => {
  const before = { ...process.env };
  try {
    delete process.env.SOLANA_MAINNET_RPC_URL; delete process.env.SOLANA_MAINNET_FEE_WALLET;
    assert.equal(solanaReady(false), false);
    process.env.SOLANA_MAINNET_RPC_URL = "https://rpc.example";
    assert.equal(solanaReady(false), false);
    process.env.SOLANA_MAINNET_FEE_WALLET = "0x0000000000000000000000000000000000000001";
    assert.equal(solanaReady(false), false);
    process.env.SOLANA_MAINNET_FEE_WALLET = "7EYnhQoR9YM3N7UoaKRoA44Uy8JeaZV3qyouov87awMs";
    assert.equal(solanaReady(false), true);
  } finally { process.env = before; }
});

test("the browser gets Solana's answer and never the provider address", async () => {
  const before = { ...process.env }, seen: string[] = [];
  let mode = "ok";
  const provider = createServer((req, res) => {
    seen.push(req.url!);
    if (mode === "denied") { res.statusCode = 401; return res.end('{"error":"bad api-key=SECRET"}'); }
    if (mode === "busy") { res.statusCode = 429; return res.end('{"error":"quota api-key=SECRET"}'); }
    res.end('{"jsonrpc":"2.0","id":1,"result":42}');
  });
  const app = express(); app.use(express.json()); registerSolanaRoutes(app);
  const site = createServer(app);
  try {
    process.env.SOLANA_MAINNET_RPC_URL = `http://127.0.0.1:${await listen(provider)}/?api-key=SECRET`;
    const base = `http://127.0.0.1:${await listen(site)}`;
    const call = async (method: string) => {
      const response = await fetch(base + "/api/solana/live/rpc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }) });
      return { status: response.status, text: await response.text() };
    };
    assert.deepEqual(await call("getBlockHeight"), { status: 200, text: '{"jsonrpc":"2.0","id":1,"result":42}' });
    assert.equal((await call("requestAirdrop")).status, 400);
    assert.equal(seen.length, 1);
    for (const [next, status] of [["denied", 502], ["busy", 429]] as const) {
      mode = next;
      const answer = await call("getBlockHeight");
      assert.equal(answer.status, status);
      assert.doesNotMatch(answer.text, /SECRET|api-key/);
    }
    delete process.env.SOLANA_MAINNET_RPC_URL;
    assert.equal((await call("getBlockHeight")).status, 503);
  } finally { process.env = before; site.close(); provider.close(); }
});
