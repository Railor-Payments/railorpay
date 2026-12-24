import { PublicKey, Connection, type ParsedTransactionWithMeta } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { solanaRpc } from "./solanaRpc.js";
import { assertSolanaCluster, memoProgram, solanaMint } from "../../shared/settlement.js";

export function solanaOwner(key: string) {
  try {
    const address = new PublicKey(key);
    return address.toBase58() === key && PublicKey.isOnCurve(address.toBytes()) && key !== PublicKey.default.toBase58();
  } catch { return false; }
}

export function solanaFee(test: boolean) {
  return test ? process.env.SOLANA_DEVNET_FEE_WALLET : process.env.SOLANA_MAINNET_FEE_WALLET;
}

export function solanaReady(test: boolean): boolean {
  const fee = solanaFee(test);
  return !!solanaRpc(test) && !!fee && solanaOwner(fee);
}

export interface SolanaOrder {
  test:boolean; id:string; signature:string; payer:string; merchant:string; net:bigint;
  feeWallet:string|null; fee:bigint;
}

export function matchesOrder(tx: ParsedTransactionWithMeta, order:SolanaOrder) {
  const {meta,transaction:{message,signatures}}=tx;
  const {payer,merchant,feeWallet,fee,net,signature,id,test}=order;
  if (!meta || meta.err!==null || signatures[0]!==signature || !message.accountKeys[0]?.signer ||
      message.accountKeys[0].pubkey.toBase58()!==payer || payer===merchant || payer===feeWallet ||
      merchant===feeWallet || !solanaOwner(payer) || net<=BigInt(0)) return false;
  const memos=message.instructions.filter(i=>i.programId.toBase58()===memoProgram);
  if(memos.length!==1 || !("parsed" in memos[0]) || memos[0].parsed!=="railorpay:"+id) return false;
  const mint=solanaMint(test);
  function delta(owner:string) {
    const ata=getAssociatedTokenAddressSync(new PublicKey(mint),new PublicKey(owner));
    const idx=message.accountKeys.findIndex(a=>a.pubkey.equals(ata));
    const pre=meta?.preTokenBalances?.find(b=>b.accountIndex===idx);
    const post=meta?.postTokenBalances?.find(b=>b.accountIndex===idx);
    if(idx<0 || !post || !meta?.preTokenBalances || [pre,post].some(b=>b &&
        (b.owner!==owner || b.mint!==mint || b.programId!==TOKEN_PROGRAM_ID.toBase58() || b.uiTokenAmount.decimals!==6))) return null;
    return BigInt(post.uiTokenAmount.amount)-BigInt(pre?.uiTokenAmount.amount??"0");
  }
  return delta(payer)===-(net+fee) && delta(merchant)===net && (feeWallet ? delta(feeWallet)===fee : fee===BigInt(0));
}

export async function verifySolanaOrder(order:SolanaOrder) {
  const rpc=solanaRpc(order.test);
  if(!rpc)throw new Error("Solana RPC unavailable");
  const connection=new Connection(rpc,{commitment:"finalized",disableRetryOnRateLimit:true});
  assertSolanaCluster(order.test, await connection.getGenesisHash());
  const tx=await connection.getParsedTransaction(order.signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
  if(!tx || !tx.blockTime) return [{state:"pending"}] as const;
  if(!matchesOrder(tx,order))return [{state:"invalid"}] as const;
  return [{state:"verified",timestamp:new Date(tx.blockTime*1000)}] as const;
}

/** Did this transaction add exactly this amount of USDC to the customer's wallet? */
export async function verifySolanaRefund(test:boolean, signature:string, customer:string, amount:bigint) {
  const rpc=solanaRpc(test);
  if(!rpc)throw new Error("Solana RPC unavailable");
  const connection=new Connection(rpc,{commitment:"finalized",disableRetryOnRateLimit:true});
  assertSolanaCluster(test, await connection.getGenesisHash());
  const tx=await connection.getParsedTransaction(signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
  if(!tx || !tx.blockTime) return {state:"pending"} as const;
  const mint=solanaMint(test);
  const total=(balances:NonNullable<ParsedTransactionWithMeta["meta"]>["postTokenBalances"])=>(balances??[])
    .filter(b=>b.owner===customer && b.mint===mint).reduce((sum,b)=>sum+BigInt(b.uiTokenAmount.amount),BigInt(0));
  if(!tx.meta || tx.meta.err!==null || total(tx.meta.postTokenBalances)-total(tx.meta.preTokenBalances)!==amount) return {state:"invalid"} as const;
  return {state:"verified",timestamp:new Date(tx.blockTime*1000)} as const;
}
