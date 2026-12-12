import {test} from "node:test";
import assert from "node:assert/strict";
import {Keypair, PublicKey,type ParsedTransactionWithMeta} from "@solana/web3.js";
import {getAssociatedTokenAddressSync,TOKEN_PROGRAM_ID} from "@solana/spl-token";
import {assertSolanaCluster,destinations,settlementFields,acceptsSettlement,solanaMint,memoProgram} from "../../shared/settlement.js";
import {matchesOrder} from "./solanaReceipt.js";

test("settlement allowlist is isolated by chain, currency, mode and native token",()=>{
  for(const test of [false,true]){
    const ids=test?[5042002,84532,103]:[5042,8453,101];
    for(const id of ids){
      assert.equal(acceptsSettlement(id,test,"USDC"),true);
      assert.equal(acceptsSettlement(id,!test,"USDC"),false);
      assert.equal(acceptsSettlement(id,test,"EURC"),id===ids[0]);
      assert.equal(acceptsSettlement(id,test,"USDC","USDC_ARC"),id===ids[0]);
      for(const currency of ["USYC","USDT","ETH"]) assert.equal(acceptsSettlement(id,test,currency),false);
    }
    for(const id of [1,11155111,5,26])assert.equal(acceptsSettlement(id,test,"USDC"),false);
  }
});

test("Solana requires a signed order memo, exact native USDC deltas and the fee",()=>{
  const owners=Array.from({length:3},()=>Keypair.generate().publicKey);
  const [payer,merchant,feeWallet]=owners.map(k=>k.toBase58());
  const order={payer,merchant,feeWallet,test:true,id:"order",signature:"AbC",net:BigInt(995),fee:BigInt(5)};
  const mint=solanaMint(true);
  const balances=(values:number[])=>owners.map((owner,i)=>({accountIndex:i+1,owner:owner.toBase58(),mint,programId:TOKEN_PROGRAM_ID.toBase58(),uiTokenAmount:{amount:String(values[i]),decimals:6}}));
  const tx={transaction:{signatures:["AbC"],message:{
    accountKeys:[{pubkey:owners[0],signer:true},...owners.map(key=>({pubkey:getAssociatedTokenAddressSync(new PublicKey(mint),key)}))],
    instructions:[{programId:new PublicKey(memoProgram),parsed:"railorpay:order"}]
  }},meta:{err:null,preTokenBalances:balances([1000,0,0]),postTokenBalances:balances([0,995,5])}} as unknown as ParsedTransactionWithMeta;
  assert.ok(matchesOrder(tx,order));
  for(const change of [{signature:"abc"},{id:"other"},{test:false},{fee:BigInt(4)},{merchant:payer},{net:BigInt(996)}])
    assert.equal(matchesOrder(tx,{...order,...change}),false);
  tx.meta!.postTokenBalances![2].uiTokenAmount.amount="0";
  assert.equal(matchesOrder(tx,order),false);
});
test("each merchant choice maps to a valid route and only Solana uses a separate address",()=>{
  for(const mode of [true,false])for(const choice of destinations){
    const route=settlementFields(choice,mode," owner ");
    assert.ok(acceptsSettlement(route.paymentChainId,mode,route.currency));
    assert.equal(route.settlementCurrency,route.currency);
    assert.equal(route.solanaWallet,choice==="USDC_SOLANA"?"owner":undefined);
    assert.equal(route.paymentChainId,({USDC:mode?5042002:5042,EURC:mode?5042002:5042,USDC_BASE:mode?84532:8453,USDC_SOLANA:mode?103:101})[choice]);
  }
});

test("Solana RPC must match the checkout mode", () => {
  const devnet = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
  const mainnet = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
  assertSolanaCluster(true, devnet);
  assertSolanaCluster(false, mainnet);
  assert.throws(() => assertSolanaCluster(true, mainnet), /Devnet/);
  assert.throws(() => assertSolanaCluster(false, devnet), /Mainnet/);
});
