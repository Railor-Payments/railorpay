import { createSolanaKitAdapterFromProvider } from "@circle-fin/adapter-solana-kit";
import { createSolanaRpc, address } from "@solana/kit";
import { realBuffer } from "./buffer";
import { solanaRpcUrl, solanaWallet } from "./solanaWallet";

interface BrowserWallet {
  publicKey?: {toBase58():string};
  connect(): Promise<{publicKey:{toBase58():string}}>;
  signTransaction(tx:unknown):Promise<unknown>;
  disconnect():Promise<void>;
}

export async function solanaSource(test:boolean,expected?:string){
  realBuffer();
  const wallet=solanaWallet<BrowserWallet>();
  if(!wallet?.signTransaction)throw new Error("Open this page in a browser with Phantom or Solflare, then connect your Solana wallet.");
  const connection=await wallet.connect();
  const owner=address(connection.publicKey.toBase58());
  if(expected && owner!==expected)throw new Error("Your Solana account changed. Reconnect the account used for this transfer.");
  const adapter=createSolanaKitAdapterFromProvider({
    provider:{
      address:owner,isConnected:true,
      connect:async()=>({address:owner}),
      disconnect:()=>wallet.disconnect(),
      signTransaction:async tx=>{
        if(wallet.publicKey?.toBase58()!==owner)throw new Error("Reconnect the selected Solana account.");
        return wallet.signTransaction(tx);
      }
    },
    getRpc:()=>createSolanaRpc(solanaRpcUrl(test))
  });
  return {adapter,owner};
}
