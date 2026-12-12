import type { Address, Hash } from "viem";

export interface CCTPBridgeRequest {
  amount: string;
  currency: 'USDC' | 'EURC' | 'USYC';
  fromChainId: number;
  toChainId: number;
  fromAddress: Address;
  toAddress: Address;
  isTestnet?: boolean;
}

export interface CCTPBridgeResult {
  bridgeId: string;
  burnTxHash?: Hash;
  attestation?: string;
  mintTxHash?: Hash;
  status: 'pending' | 'burning' | 'attesting' | 'minting' | 'completed' | 'failed';
  estimatedTime: number;
}


export async function initiateCCTPBurn(request: CCTPBridgeRequest): Promise<{nonce: bigint; burnTxHash: Hash}> {
  throw new Error("Use the wallet bridge to sign a CCTP burn.");
}

export async function completeCCTPMint(request: CCTPBridgeRequest, burnTxHash: Hash, messageHash: string): Promise<{mintTxHash: Hash}> {
  throw new Error("Resume the transfer in the wallet bridge.");
}

export function estimateCCTPBridge(
  fromChainId: number,
  toChainId: number,
  currency: 'USDC' | 'EURC' | 'USYC',
  isTestnet: boolean,
  useFastTransfer: boolean = true
): { estimatedTime: number; estimatedFees: string } {
  // Fast Transfer times (faster than finality)
  if (useFastTransfer) {
    return {
      estimatedTime: isTestnet ? 30 : 60, // seconds
      estimatedFees: isTestnet ? '0.01' : '0.05', // Minimal fees
    };
  }

  // Standard Transfer times (wait for hard finality)
  return {
    estimatedTime: isTestnet ? 900 : 1800, // 15-30 minutes
    estimatedFees: isTestnet ? '0.01' : '0.05',
  };
}

/**
 * Check if CCTP is supported for a chain and currency
 */
export function supportsCCTP(chainId: number, currency: 'USDC' | 'EURC' | 'USYC', isTestnet: boolean): boolean {
  return currency === "USDC" && (isTestnet ? [5042002, 84532, 11155111] : [5042, 8453, 1]).includes(chainId);
}
