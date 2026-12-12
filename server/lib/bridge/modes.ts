/**
 * Server-side Bridge Mode Utilities
 * Checks for Circle Wallets configuration
 */

export type BridgeMode = 'eoa' | 'circleWallets';

const ARC_TESTNET_CHAIN_ID = 5042002;
const ARC_MAINNET_CHAIN_ID = 5042;

export interface BridgeModeContext {
  sourceChain: number;
  isTestnet?: boolean;
}

/**
 * Check if Circle Wallets environment variables are configured
 */
export function hasCircleWalletsConfig(): boolean {
  return !!(
    process.env.CIRCLE_API_KEY &&
    process.env.CIRCLE_ENTITY_SECRET &&
    (process.env.CIRCLE_WALLET_ID || process.env.CIRCLE_WALLET_SET_ID)
  );
}

/**
 * Get bridge mode for a given source chain (server-side)
 * 
 * Rules:
 * - If sourceChain is Arc and Circle Wallets env vars exist => 'circleWallets'
 * - Otherwise => 'eoa'
 */
export function getBridgeMode(context: BridgeModeContext): BridgeMode {
  const { sourceChain, isTestnet = true } = context;
  
  const arcChainId = isTestnet ? ARC_TESTNET_CHAIN_ID : ARC_MAINNET_CHAIN_ID;
  const isArcSource = sourceChain === arcChainId;
  
  if (isArcSource && hasCircleWalletsConfig()) {
    return 'circleWallets';
  }
  
  return 'eoa';
}

/**
 * Get human-readable mode description
 */
export function getModeDescription(mode: BridgeMode): string {
  switch (mode) {
    case 'eoa':
      return 'Client-side (EOA)';
    case 'circleWallets':
      return 'Server-side (Circle Wallets)';
    default:
      return 'Unknown';
  }
}
