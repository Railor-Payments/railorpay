import { Buffer } from "buffer";
import bs58 from "bs58";
import { parseUnits } from "viem";
import { assertSolanaCluster, memoProgram, solanaMint } from "@shared/settlement";
import { realBuffer } from "./buffer";
import { solanaRpcUrl, solanaWallet } from "./solanaWallet";
import type { Transaction } from "@solana/web3.js";

interface Wallet {
  connect():Promise<{publicKey:{toBase58():string}}>;
  signTransaction(tx:Transaction):Promise<Transaction>;
}
export type SolPayment = {
  id:string; isTest:boolean; merchantWallet:string|null; tokenAddress?:string;
  platformFeeInfo?:{netMerchantAmount:string;wallet:string|null;feeAmount:string}|null;
};

/** Solana checked the transaction and turned it down, so nothing was sent. */
export class PaymentRefused extends Error {}

export async function signOrder(order:SolPayment,expected?:string) {
  const wallet=solanaWallet<Wallet>();
  if(!wallet?.signTransaction)throw new Error("Open this checkout in Phantom or Solflare.");
  const fee=order.platformFeeInfo;
  if(!fee || !order.merchantWallet || order.tokenAddress!==solanaMint(order.isTest))throw new Error("Invalid checkout instructions.");
  realBuffer();
  const {Connection,PublicKey,SendTransactionError,Transaction,TransactionInstruction}=await import("@solana/web3.js");
  const {createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync,createTransferCheckedInstruction}=await import("@solana/spl-token");
  const payer=new PublicKey((await wallet.connect()).publicKey.toBase58());
  if(expected && payer.toBase58()!==expected)throw new Error("Reconnect the Solana wallet that received the bridge transfer.");
  const mint=new PublicKey(order.tokenAddress);
  const source=getAssociatedTokenAddressSync(mint,payer);
  const client=new Connection(solanaRpcUrl(order.isTest),"confirmed");
  assertSolanaCluster(order.isTest, await client.getGenesisHash());
  const block=await client.getLatestBlockhash();
  const tx=new Transaction({...block,feePayer:payer});
  function transfer(recipient:string,value:string) {
    const owner=new PublicKey(recipient);
    if(owner.equals(payer))throw new Error("Use a separate payer wallet.");
    const ata=getAssociatedTokenAddressSync(mint,owner);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(payer,ata,owner,mint),
      createTransferCheckedInstruction(source,mint,ata,payer,parseUnits(value,6),6));
  }
  transfer(order.merchantWallet,fee.netMerchantAmount);
  if(fee.wallet)transfer(fee.wallet,fee.feeAmount);
  tx.add(new TransactionInstruction({keys:[],programId:new PublicKey(memoProgram),data:Buffer.from("railorpay:"+order.id)}));
  const fresh=await fetch("/api/payments/"+order.id,{cache:"no-store"}).then(r=>r.json());
  if(fresh.status!=="created" || fresh.checkoutUnavailableReason || fresh.merchantWallet!==order.merchantWallet ||
      fresh.tokenAddress!==order.tokenAddress || fresh.platformFeeInfo?.wallet!==fee.wallet ||
      fresh.platformFeeInfo.netMerchantAmount!==fee.netMerchantAmount || fresh.platformFeeInfo.feeAmount!==fee.feeAmount ||
      (fresh.expiresAt && Date.parse(fresh.expiresAt)<=Date.now())) throw new Error("Checkout changed. Reload before paying.");
  const signed=await wallet.signTransaction(tx);
  const raw=signed.serialize();
  if(!signed.signature) throw new Error("Missing wallet signature.");
  const txHash=bs58.encode(signed.signature);
  return {attempt:{payerWallet:payer.toBase58(),txHash,lastValidBlockHeight:block.lastValidBlockHeight},send:async()=>{
    try{return await client.sendRawTransaction(raw,{maxRetries:3})}
    catch(e){
      if(!(e instanceof SendTransactionError) || /already been processed/i.test(e.message))throw e;
      throw new PaymentRefused("Solana refused this payment, so nothing was sent. Check that your wallet has enough USDC and a little SOL for fees, then try again.");
    }
  }};
}

/** True only when Solana can no longer accept this transaction and never did, so paying again is safe. */
export async function neverLanded(test:boolean,attempt:{txHash:string;lastValidBlockHeight?:number}) {
  if(!attempt.lastValidBlockHeight)return false;
  realBuffer();
  const {Connection}=await import("@solana/web3.js");
  const client=new Connection(solanaRpcUrl(test),"finalized");
  // Height first: a transaction that landed before this height shows up in the status that follows.
  if(await client.getBlockHeight("finalized")<=attempt.lastValidBlockHeight+150)return false;
  const {value:[status]}=await client.getSignatureStatuses([attempt.txHash],{searchTransactionHistory:true});
  return status===null;
}
