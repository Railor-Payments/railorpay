import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { arcRpc } from "../config.js";
import { registerNetworkRoutes } from "./networks.js";

test("each network uses its own RPC, and the status page never shows the address", async () => {
  const keys = ["ARC_MAINNET_RPC_URL", "ARC_TESTNET_RPC_URL", "BASE_MAINNET_RPC_URL", "BASE_SEPOLIA_RPC_URL", "SOLANA_MAINNET_RPC_URL", "SOLANA_MAINNET_FEE_WALLET", "SOLANA_DEVNET_FEE_WALLET"];
  const before = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const chains: Record<string, string> = { "/arc?key=SECRET": "0x13b2", "/arctest": "0x4cef52", "/base": "0x1" };
  const rpc = createServer((req, res) => { const result = chains[req.url!]; res.statusCode = result ? 200 : 500; res.end(result ? JSON.stringify({ jsonrpc: "2.0", id: 1, result }) : "down"); });
  await new Promise<void>(done => rpc.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${(rpc.address() as AddressInfo).port}`;
  const app = express(); registerNetworkRoutes(app);
  const site = app.listen(0, "127.0.0.1"); await new Promise(done => site.once("listening", done));
  try {
    for (const key of keys) delete process.env[key];
    assert.match(arcRpc(5042), /mainnet/); assert.match(arcRpc(5042002), /testnet/);
    Object.assign(process.env, { ARC_MAINNET_RPC_URL: at + "/arc?key=SECRET", ARC_TESTNET_RPC_URL: at + "/arctest", BASE_MAINNET_RPC_URL: at + "/base", BASE_SEPOLIA_RPC_URL: at + "/down" });
    const text = await (await fetch(`http://127.0.0.1:${(site.address() as AddressInfo).port}/api/networks/status`)).text();
    assert.deepEqual(JSON.parse(text), { liveCheckout: false, live: { arc: "ok", base: "wrong network", solana: "off" }, test: { arc: "ok", base: "no answer", solana: "off" } });
    assert.ok(!text.includes("SECRET"));
  } finally {
    for (const key of keys) if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    site.close(); rpc.close();
  }
});
