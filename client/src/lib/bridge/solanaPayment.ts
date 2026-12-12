import { Buffer } from "buffer";
import bs58 from "bs58";
import { parseUnits } from "viem";
import { assertSolanaCluster, memoProgram, solanaMint } from "@shared/settlement";
import type { Transaction } from "@solana/web3.js";

interface Wallet {
  connect():Promise<{publicKey:{toBase58():string}}>;
  signTransaction(tx:Transaction):Promise<Transaction>;
}
export type SolPayment = {
  id:string; isTest:boolean; merchantWallet:string|null; tokenAddress?:string;
  platformFeeInfo?:{netMerchantAmount:string;wallet:string|null;feeAmount:string}|null;
};

export async function signOrder(order:SolPayment,expected?:string) {
  const rpc=order.isTest?import.meta.env.VITE_SOLANA_DEVNET_RPC_URL:import.meta.env.VITE_SOLANA_MAINNET_RPC_URL;
  if(!rpc)throw new Error("The Solana checkout RPC is not configured.");
  const browser=window as Window & {phantom?:{solana?:Wallet};solflare?:Wallet;solana?:Wallet};
  const wallet=browser.phantom?.solana ?? browser.solflare ?? browser.solana;
  if(!wallet?.signTransaction)throw new Error("Open this checkout in Phantom or Solflare.");
  const fee=order.platformFeeInfo;
  if(!fee || !order.merchantWallet || order.tokenAddress!==solanaMint(order.isTest))throw new Error("Invalid checkout instructions.");
  globalThis.Buffer ??= Buffer;
  const {Connection,PublicKey,Transaction,TransactionInstruction}=await import("@solana/web3.js");
  const {createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync,createTransferCheckedInstruction}=await import("@solana/spl-token");
  const payer=new PublicKey((await wallet.connect()).publicKey.toBase58());
  if(expected && payer.toBase58()!==expected)throw new Error("Reconnect the Solana wallet that received the bridge transfer.");
  const mint=new PublicKey(order.tokenAddress);
  const source=getAssociatedTokenAddressSync(mint,payer);
  const client=new Connection(rpc,"confirmed");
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
  return {attempt:{payerWallet:payer.toBase58(),txHash},send:()=>client.sendRawTransaction(raw,{maxRetries:3})};
}
