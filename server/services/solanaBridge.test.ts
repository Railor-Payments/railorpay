import test from "node:test";
import assert from "node:assert/strict";
import { BridgeKit } from "@circle-fin/bridge-kit";
import { networks } from "../../client/src/lib/bridge/eoaBridge.js";
import { solanaSource } from "../../client/src/lib/bridge/solanaSource.js";

test("funding choices use Circle USDC on the correct mainnet or test network",()=>{
  const kit = new BridgeKit();
  for(const mode of ["live","test"] as const){
    const chains=kit.getSupportedChains({isTestnet:mode==="test"});
    assert.deepEqual(networks[mode].map(name=>chains.find(c=>c.chain===name)?.cctp?.domain),[26,6,0,5]);
    const mint=chains.find(c=>c.chain===networks[mode][3])?.usdcAddress;
    assert.equal(mint,mode==="live"?"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v":"4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
  }
});

test("Solana adapter resolves an injected account without authorizing a transfer",async()=>{
  const publicKey={toBase58:()=>"11111111111111111111111111111111"};
  const wallet={publicKey,connect:async()=>({publicKey}),signTransaction:()=>assert.fail("No signature needed")};
  Object.defineProperty(globalThis,"window",{value:{location:{origin:"https://pay.example"},phantom:{solana:wallet}},configurable:true});
  try {
    const {owner,adapter}=await solanaSource(true);
    assert.equal(owner, publicKey.toBase58());
    assert.ok(adapter);
    await assert.rejects(solanaSource(true,"different"),/account changed/);
  } finally {Reflect.deleteProperty(globalThis,"window")}
});
