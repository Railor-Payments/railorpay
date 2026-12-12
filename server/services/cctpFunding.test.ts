import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {encodeFunctionData,zeroHash,type PublicClient} from "viem";
import {burnQuote,fundingDomain,gatewayAbi,fundingQuote} from "../../client/src/lib/bridge/usdtFunding.js";

test("Circle fee allowance covers the whole burn and a fixed forward fee",()=>{
  for(const bps of [0,0.25,1,2.5])for(const net of [1,1000000,100000000,1000000000000]){
    const burn=burnQuote(BigInt(net),bps,38518);
    const fee=(burn*BigInt(bps*100)+BigInt(999999))/BigInt(1000000);
    assert.ok(burn-fee-BigInt(38518)>=BigInt(net));
  }
  assert.throws(()=>burnQuote(BigInt(100),10000,1));
  assert.throws(()=>burnQuote(BigInt(100),1,NaN));
});

test("checkout and compiled Solidity use identical tuple encoding",()=>{
  const abi=JSON.parse(readFileSync("contracts/RailorCctpFunding.abi.json","utf8"));
  const request={order:zeroHash,domain:26,solanaOwner:zeroHash,solanaAta:zeroHash,
    minimumUsdc:BigInt(1000000),maxBridgeFee:BigInt(50000),maxUsdt:BigInt(1100000),deadline:BigInt(2000000000)};
  assert.equal(encodeFunctionData({abi,functionName:"fund",args:[request]}),
    encodeFunctionData({abi:gatewayAbi,functionName:"fund",args:[request]}));
  assert.deepEqual([5042,8453,101].map(fundingDomain),[26,6,5]);
  for(const chain of [1,5042002,84532,103])assert.throws(()=>fundingDomain(chain));
});

test("a missing or mismatched contract blocks the route before approval",async()=>{
  const address="0x1111111111111111111111111111111111111111";
  for(const code of [undefined,"0x1234"]){
    const client={getCode:async()=>code} as unknown as PublicClient;
    await assert.rejects(fundingQuote(client,address,address,"id",101,"1"),/Unverified/);
  }
});
