/**
 * Bridge Service
 * Handles cross-chain bridging using Circle CCTP (Cross-Chain Transfer Protocol)
 * Supports USDC canonical burn-and-mint bridging
 * 
 * CCTP Flow:
 * 1. Burn USDC on source chain via TokenMessenger.depositForBurn()
 * 2. Wait for Circle Attestation Service to attest to the burn
 * 3. Mint USDC on destination chain via MessageTransmitter.receiveMessage()
 * 
 * Fast Transfer: Uses Circle's Fast Transfer Allowance for faster-than-finality transfers (~30s)
 * Standard Transfer: Waits for hard finality (~15-30 minutes)
 */

import { estimateCCTPBridge, supportsCCTP as cctpSupports } from './cctpService.js';

// ARC chain ID (testnet and mainnet)
const ARC_TESTNET_CHAIN_ID = 5042002;
const ARC_MAINNET_CHAIN_ID = 5042;

export interface BridgeRequest {
  amount: string;
  currency: 'USDC' | 'EURC' | 'USYC';
  fromChainId: number;
  toChainId: number;
  fromAddress: `0x${string}`;
  toAddress: `0x${string}`;
  isTestnet?: boolean;
}

export interface BridgeEstimate {
  estimatedTime: number; // seconds
  estimatedFees: string; // in settlement currency
  steps: string[];
}


/**
 * Estimate bridge time and fees
 */
export async function estimateBridge(request: BridgeRequest): Promise<BridgeEstimate> {
  const isTestnet = request.isTestnet ?? true;
  const arcChainId = isTestnet ? ARC_TESTNET_CHAIN_ID : ARC_MAINNET_CHAIN_ID;
  const fromIsArc = request.fromChainId === arcChainId;
  const toIsArc = request.toChainId === arcChainId;

  if (!isValidCCTPRoute(request.fromChainId, request.toChainId, request.currency, isTestnet)) {
    throw new Error(`CCTP not supported for this bridge route`);
  }

  // Use CCTP service to estimate bridge time and fees
  // Fast Transfer enables ~30s transfers (testnet) vs ~15min standard
  const { estimatedTime, estimatedFees: cctpFees } = estimateCCTPBridge(
    request.fromChainId,
    request.toChainId,
    request.currency,
    isTestnet,
    true // Use Fast Transfer by default
  );
  
  const estimatedFees = cctpFees;

  // Determine bridge direction for steps description
  const fromChainName = fromIsArc ? 'Arc Network' : `chain ${request.fromChainId}`;
  const toChainName = toIsArc ? 'Arc Network' : `chain ${request.toChainId}`;

  // Determine if using Fast Transfer or Standard Transfer
  const useFastTransfer = estimatedTime < 120; // Less than 2 minutes = Fast Transfer
  
  const steps = [
    `Burn ${request.amount} ${request.currency} on ${fromChainName}`,
    useFastTransfer 
      ? 'Wait for Circle attestation (Fast Transfer - ~30s)'
      : 'Wait for Circle attestation (Standard Transfer - ~15min)',
    `Mint ${request.amount} ${request.currency} on ${toChainName}`,
  ];

  return {
    estimatedTime,
    estimatedFees,
    steps,
  };
}

/**
 * Check if a chain supports CCTP bridging
 */
export function supportsCCTP(chainId: number, currency: 'USDC' | 'EURC' | 'USYC', isTestnet: boolean): boolean {
  return cctpSupports(chainId, currency, isTestnet);
}

/**
 * Check if a bridge route is valid for CCTP
 * CCTP bridges work:
 * - FROM CCTP-supported chains (Base, Ethereum, etc.) TO Arc Network
 * - FROM Arc Network TO CCTP-supported chains (Base, Ethereum, etc.)
 */
export function isValidCCTPRoute(
  fromChainId: number,
  toChainId: number,
  currency: 'USDC' | 'EURC' | 'USYC',
  isTestnet: boolean
): boolean {
  return fromChainId !== toChainId && supportsCCTP(fromChainId, currency, isTestnet) && supportsCCTP(toChainId, currency, isTestnet);
}

/**
 * Get supported payment assets for a given settlement currency
 */
export function getSupportedPaymentAssets(
  settlementCurrency: 'USDC' | 'EURC' | 'USYC',
  isTestnet: boolean
): Array<{ asset: string; chainId: number; chainName: string; requiresBridge: boolean; requiresSwap: boolean }> {
  const assets = [];

  // Always support native settlement currency on Arc
  assets.push({
    asset: `${settlementCurrency}_ARC`,
    chainId: isTestnet ? ARC_TESTNET_CHAIN_ID : ARC_MAINNET_CHAIN_ID,
    chainName: 'Arc Network',
    requiresBridge: false,
    requiresSwap: false,
  });

  // CCTP is a separate merchant wallet operation, not a hosted payment asset.
  return assets;
}

/**
 * Generate conversion path description
 */
export function generateConversionPath(
  paymentAsset: string,
  settlementCurrency: 'USDC' | 'EURC' | 'USYC',
  isTestnet: boolean
): string {
  const [asset, chain] = paymentAsset.split('_');
  const chainName = chain === 'ARC' ? 'Arc Network' : chain.replace('_', ' ');

  if (asset === settlementCurrency && chain === 'ARC') {
    return 'Direct payment on Arc Network';
  }

  if (asset === settlementCurrency) {
    return `${asset} on ${chainName} → Bridge via CCTP → ${settlementCurrency} on Arc`;
  }

  if (asset === 'ETH') {
    return `ETH on ${chainName} → Swap to ${settlementCurrency} → Bridge via CCTP → ${settlementCurrency} on Arc`;
  }

  return `${asset} on ${chainName} → ${settlementCurrency} on Arc`;
}

/**
 * Estimate conversion fees and time
 */
export function estimateConversion(
  paymentAsset: string,
  settlementCurrency: 'USDC' | 'EURC' | 'USYC',
  amount: string,
  isTestnet: boolean
): { estimatedTime: number; estimatedFees: string; conversionPath: string } {
  const [asset, chain] = paymentAsset.split('_');
  const requiresSwap = asset !== settlementCurrency;
  const requiresBridge = chain !== 'ARC';

  let estimatedTime = 0;
  let estimatedFees = '0';

  // Swap time (if needed)
  if (requiresSwap) {
    estimatedTime += isTestnet ? 10 : 30; // Simulated swap time
    estimatedFees = (parseFloat(estimatedFees) + (isTestnet ? 0.01 : 0.05)).toFixed(2);
  }

  // Bridge time (if needed)
  if (requiresBridge) {
    estimatedTime += isTestnet ? 20 : 45; // CCTP bridge time
    estimatedFees = (parseFloat(estimatedFees) + (isTestnet ? 0.01 : 0.05)).toFixed(2);
  }

  // Direct payment on Arc
  if (!requiresSwap && !requiresBridge) {
    estimatedTime = 1; // Sub-second finality on Arc
    estimatedFees = '0';
  }

  const conversionPath = generateConversionPath(paymentAsset, settlementCurrency, isTestnet);

  return {
    estimatedTime,
    estimatedFees,
    conversionPath,
  };
}

