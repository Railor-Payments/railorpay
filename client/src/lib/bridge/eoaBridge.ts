import { BridgeKit, type BridgeResult } from "@circle-fin/bridge-kit";
import { createAdapterFromProvider } from "@circle-fin/adapter-viem-v2";
import type { Address, EIP1193Provider } from "viem";

export const networks = {
  test: ["Arc_Testnet", "Base_Sepolia", "Solana_Devnet"],
  live: ["Arc", "Base", "Solana"],
} as const;

export async function prepareBridge(provider: EIP1193Provider, account: Address, test: boolean, source: string, destination: string, amount: string, expectedSolana?: string) {
  const chains = test ? networks.test : networks.live;
  // Ethereum is no longer offered. A transfer already sent from it can still be finished.
  const from = ([...chains, test ? "Ethereum_Sepolia" : "Ethereum"] as const).find(c => c === source);
  const to = chains.find(c => c === destination);
  if (!from || !to || from === to) throw new Error("Choose two different networks in the same mode.");
  if (!/^\d+(\.\d{1,6})?$/.test(amount) || !(Number(amount)>0)) throw new Error("Enter a positive USDC amount with up to six decimal places.");
  const [wallet] = await provider.request({method:"eth_accounts"});
  if (wallet?.toLowerCase() !== account.toLowerCase()) throw new Error("Reconnect the selected wallet.");
  const kit = new BridgeKit();
  const adapter = await createAdapterFromProvider({provider});
  const toSolana=to.startsWith("Solana");
  const solana = toSolana || from.startsWith("Solana") ? await (await import("./solanaSource")).solanaSource(test,expectedSolana) : undefined;
  const sender=toSolana ? adapter : solana?.adapter ?? adapter;
  const receiver=toSolana ? solana!.adapter : adapter;
  const recipient=toSolana ? solana!.owner : account;
  const transferSpeed = from.startsWith("Arc") ? "SLOW" as const : "FAST" as const;
  const params = {from:{adapter:sender,chain:from}, to:{adapter:receiver,chain:to, recipientAddress:recipient}, config:{transferSpeed}, amount, token:"USDC" as const};
  const forwarded={...params,to:{chain:to,recipientAddress:recipient,useForwarder:true as const},config:{transferSpeed,feePayment:"source" as const}};
  return {
    solanaAccount:solana?.owner,
    estimate: () => kit.estimate(params),
    estimateExact: () => kit.estimate(forwarded),
    sendExact: (quote:string) => kit.bridge({...forwarded,quote}),
    send: () => kit.bridge(params),
    retry: (result:BridgeResult) => kit.retry(result,{from:sender,to:receiver}),
  };
}