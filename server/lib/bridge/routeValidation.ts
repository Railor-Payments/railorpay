/**
 * Route Validation for Bridge Operations
 * Validates if a bridge route is supported by Circle Bridge Kit
 */

import { isValidCCTPRoute } from "../../services/bridgeService.js";
import { AppError } from './appError.js';
import { getBridgeMode, type BridgeMode } from './modes.js';

const ARC_TESTNET_CHAIN_ID = 5042002;
const ARC_MAINNET_CHAIN_ID = 5042;

export interface RouteValidationRequest {
  fromChain: number;
  toChain: number;
  currency: 'USDC' | 'EURC' | 'USYC';
  isTestnet?: boolean;
}

export interface RouteValidationResult {
  ok: true;
  mode: BridgeMode;
  supported: boolean;
  reason?: string;
}

export function validateRoute(request: RouteValidationRequest): RouteValidationResult {
  const { fromChain, toChain, currency, isTestnet = true } = request;

  // Get bridge mode
  const mode = getBridgeMode({ sourceChain: fromChain, isTestnet });

  if (!isValidCCTPRoute(fromChain, toChain, currency, isTestnet)) {
    throw new AppError("UNSUPPORTED_ROUTE", "Select USDC and two different networks in the same environment.");
  }
  return {
    ok: true,
    mode,
    supported: true,
  };
}

/**
 * Check if a route requires Circle Wallets mode
 */
export function requiresCircleWallets(fromChain: number, isTestnet: boolean): boolean {
  const arcChainId = isTestnet ? ARC_TESTNET_CHAIN_ID : ARC_MAINNET_CHAIN_ID;
  const isArcSource = fromChain === arcChainId;
  
  if (isArcSource) {
    const mode = getBridgeMode({ sourceChain: fromChain, isTestnet });
    return mode === 'circleWallets';
  }
  
  return false;
}
