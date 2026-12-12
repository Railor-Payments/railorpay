import { arcNetwork } from "@shared/arcNetwork";
const ARC_CHAIN_ID = Number(import.meta.env.VITE_ARC_CHAIN_ID || "5042002");
const network = arcNetwork(ARC_CHAIN_ID);
const ARC_EXPLORER_BASE_URL = import.meta.env.VITE_ARC_EXPLORER_URL || network.explorer;

export function getExplorerLink(txHash: string): string {
  // ArcScan uses format: https://testnet.arcscan.app/tx/{txHash}
  // Ensure txHash doesn't have leading/trailing slashes
  const cleanTxHash = txHash.trim();
  return `${ARC_EXPLORER_BASE_URL}/tx/${cleanTxHash}`;
}

export function getArcChainId(): number {
  return ARC_CHAIN_ID;
}

export function getArcNetworkName(): string {
  return network.name;
}

export function getUsdcTokenAddress(): `0x${string}` {
  // Official ARC Testnet USDC address (native currency)
  return (import.meta.env.VITE_USDC_TOKEN_ADDRESS || "0x3600000000000000000000000000000000000000") as `0x${string}`;
}

export function getEurcTokenAddress(): `0x${string}` {
  // EURC token address on Arc
  return (import.meta.env.VITE_EURC_TOKEN_ADDRESS || network.eurc) as `0x${string}`;
}

export function getUsycTokenAddress(): `0x${string}` {
  // USYC token address on Arc
  return (import.meta.env.VITE_USYC_TOKEN_ADDRESS || network.usyc) as `0x${string}`;
}

export function getTellerAddress(): `0x${string}` {
  // Teller contract address for minting/redeeming testnet tokens
  return (import.meta.env.VITE_TELLER || network.teller) as `0x${string}`;
}

export function getTokenAddress(currency: "USDC" | "EURC" | "USYC"): `0x${string}` {
  switch (currency) {
    case "EURC":
      return getEurcTokenAddress();
    case "USYC":
      return getUsycTokenAddress();
    case "USDC":
    default:
      return getUsdcTokenAddress();
  }
}

export function getTokenDecimals(currency: "USDC" | "EURC" | "USYC"): number {
  // All stablecoins on Arc use 6 decimals
  return 6;
}
