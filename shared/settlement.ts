export const baseSettlement = {
  8453: { name: "Base Mainnet", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", explorer: "https://basescan.org" },
  84532: { name: "Base Sepolia", usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", explorer: "https://sepolia.basescan.org" },
} as const;

export function isBase(id?: number | null): id is keyof typeof baseSettlement {
  return id === 8453 || id === 84532;
}

export function acceptsSettlement(id: number, test: boolean, currency: string, asset?: string | null) {
  if (id === (test ? 103 : 101)) return currency === "USDC" && (asset == null || asset === "USDC_SOLANA");
  if (id === (test ? 84532 : 8453)) return currency === "USDC" && (asset == null || asset === "USDC_BASE");
  return id === (test ? 5042002 : 5042) && (currency === "USDC" || currency === "EURC")
    && (asset == null || asset === currency + "_ARC");
}

// Railor Pay cluster identifiers, independent of CCTP domain 5.
export function isSolana(id?:number|null): id is 101|103 { return id===101 || id===103; }
export function assertSolanaCluster(test: boolean, genesisHash: string) {
  const expected = test
    ? "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
    : "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
  if (genesisHash !== expected) {
    throw new Error("Solana RPC does not match " + (test ? "Devnet" : "Mainnet") + ".");
  }
}

export function solanaMint(test:boolean) {
  return test ? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" : "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
}
export const memoProgram="MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export const destinations=["USDC","USDC_BASE","USDC_SOLANA","EURC"] as const;
export type Destination=typeof destinations[number];
export function settlementFields(choice:Destination,test:boolean,wallet?:string) {
  const currency=choice==="EURC"?"EURC":"USDC";
  const paymentChainId=choice==="USDC_SOLANA"?(test?103:101):choice==="USDC_BASE"?(test?84532:8453):(test?5042002:5042);
  return {currency,settlementCurrency:currency,paymentChainId,solanaWallet:choice==="USDC_SOLANA"?wallet?.trim():undefined};
}
