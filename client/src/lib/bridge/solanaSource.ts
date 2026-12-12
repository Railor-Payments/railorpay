import { createSolanaKitAdapterFromProvider } from "@circle-fin/adapter-solana-kit";
import { createSolanaRpc, address } from "@solana/kit";

interface BrowserWallet {
  publicKey?: {toBase58():string};
  connect(): Promise<{publicKey:{toBase58():string}}>;
  signTransaction(tx:unknown):Promise<unknown>;
  disconnect():Promise<void>;
}

export async function solanaSource(test:boolean,expected?:string){
  const injected=window as Window & {phantom?:{solana?:BrowserWallet};solflare?:BrowserWallet;solana?:BrowserWallet};
  const wallet=injected.phantom?.solana ?? injected.solflare ?? injected.solana;
  if(!wallet?.signTransaction)throw new Error("Open this page in a browser with Phantom or Solflare, then connect your Solana wallet.");
  const connection=await wallet.connect();
  const owner=address(connection.publicKey.toBase58());
  if(expected && owner!==expected)throw new Error("Your Solana account changed. Reconnect the account used for this transfer.");
  const url:string|undefined=test?import.meta.env?.VITE_SOLANA_DEVNET_RPC_URL:import.meta.env?.VITE_SOLANA_MAINNET_RPC_URL;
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
    ...(url?{getRpc:()=>createSolanaRpc(url)}:{})
  });
  return {adapter,owner};
}
