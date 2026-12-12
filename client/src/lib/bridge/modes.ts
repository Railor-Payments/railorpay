/**
 * Bridge Mode Utilities
 * Determines whether to use EOA (client-side) or Circle Wallets (server-side) mode
 */

export type BridgeMode = 'eoa' | 'circleWallets';

const ARC_TESTNET_CHAIN_ID = 5042002;
const ARC_MAINNET_CHAIN_ID = 5042;

export interface BridgeModeContext {
  sourceChain: string | number;
  isTestnet?: boolean;
}

/**
 * Check if Circle Wallets environment variables are configured
 */
export function hasCircleWalletsConfig(): boolean {
  // Check for required Circle Wallets environment variables
  // These would be on the server side, but we can check client-side indicators
  // In practice, the server will handle this check
  return false; // Client can't directly access server env vars
}

/**
 * Get bridge mode for a given source chain
 * 
 * Rules:
 * - If sourceChain is Arc Testnet/Mainnet and Circle Wallets env vars exist => 'circleWallets'
 * - Otherwise => 'eoa'
 */
export function getBridgeMode(context: BridgeModeContext): BridgeMode {
  const { sourceChain, isTestnet = true } = context;
  
  const sourceChainId = typeof sourceChain === 'string' ? parseInt(sourceChain, 10) : sourceChain;
  const arcChainId = isTestnet ? ARC_TESTNET_CHAIN_ID : ARC_MAINNET_CHAIN_ID;
  
  const isArcSource = sourceChainId === arcChainId;
  
  // For Arc as source, we need to check server-side if Circle Wallets is configured
  // The client will receive this information from the server during route validation
  // For now, default to 'eoa' and let the server reject if Circle Wallets is needed
  if (isArcSource) {
    // Client-side, we'll check via API if Circle Wallets is available
    // This is a placeholder - the actual check happens server-side
    return 'eoa'; // Default, will be overridden by server validation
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
