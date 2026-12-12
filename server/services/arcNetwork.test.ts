import test from "node:test";
import assert from "node:assert/strict";
import { arcNetwork } from "../../shared/arcNetwork.js";
import { isValidCCTPRoute, getSupportedPaymentAssets } from "./bridgeService.js";
import { validateRoute } from "../lib/bridge/routeValidation.js";
import { BridgeKit } from "@circle-fin/bridge-kit";

test("Circle and Railor Pay agree on the Arc domain and USDC routes",()=>{
  const chains=new BridgeKit().getSupportedChains();
  for (const [arc,base,eth,test] of [[5042,8453,1,false],[5042002,84532,11155111,true]] as const) {
    const chain=chains.find(c=>c.type==="evm" && c.chainId===arc);
    assert.equal(chain?.cctp?.domain,26);
    assert.equal(chain?.isTestnet,test);
    assert.equal(chain?.usdcAddress,"0x3600000000000000000000000000000000000000");
    for(const remote of [base,eth]){
      assert.ok(isValidCCTPRoute(remote,arc,"USDC",test));
      assert.ok(validateRoute({fromChain:arc,toChain:remote,currency:"USDC",isTestnet:test}).ok);
      assert.ok(!isValidCCTPRoute(remote,arc,"EURC",test));
      assert.ok(!isValidCCTPRoute(remote,arc,"USYC",test));
      assert.ok(!isValidCCTPRoute(remote,remote,"USDC",test));
      assert.ok(!isValidCCTPRoute(test?1:11155111,arc,"USDC",test));
    }
    assert.deepEqual(getSupportedPaymentAssets("USDC",test).map(a=>a.chainId),[arc]);
  }
  assert.throws(()=>arcNetwork(1));
});

test("mainnet checkout keeps test payments and EURC addresses separate",async()=>{
  process.env.ARC_CHAIN_ID="5042";
  const {getCheckoutSpec}=await import("./checkoutSpec.js");
  const payment={amount:"250",currency:"EURC",settlementCurrency:"EURC",paymentAsset:null,paymentChainId:null,metadata:null,merchantWallet:"0x"+"11".repeat(20),platformFeeWallet:"0x"+"22".repeat(20),isTest:false};
  for (const id of [5042,5042002]) {
    const spec=await getCheckoutSpec({...payment,isTest:id===5042002});
    assert.equal(spec.chainId,id);
    assert.equal(spec.tokenAddress,arcNetwork(id).eurc);
    assert.equal(spec.platformFeeInfo.feeAmount,"1.25");
  }
  await assert.rejects(getCheckoutSpec({...payment,paymentChainId:5042002}),/different network/);
});
