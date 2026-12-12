/**
 * Server-side Bridge Implementation using Circle Wallets Adapter
 * Uses Circle Bridge Kit with @circle-fin/adapter-circle-wallets
 * 
 * Note: Type assertions are used due to Bridge Kit API version differences
 */

import { BridgeKit } from '@circle-fin/bridge-kit';
import type { Address, Hash } from 'viem';
import { AppError } from './appError.js';

// Extended result type to match actual Bridge Kit responses
interface ExtendedBridgeResult {
  transferId?: string;
  sourceTxHash?: string;
  destinationTxHash?: string;
  attestation?: string;
  status?: string;
}

export interface CircleWalletsBridgeRequest {
  fromChain: number;
  toChain: number;
  amount: string;
  currency: 'USDC' | 'EURC' | 'USYC';
  recipient: Address;
  isTestnet?: boolean;
}

export interface BridgeResult {
  transferId: string;
  burnTxHash?: Hash;
  mintTxHash?: Hash;
  attestation?: string;
  status: 'pending' | 'completed' | 'failed';
  error?: AppError;
}

/**
 * Check if Circle Wallets is configured
 */
export function isCircleWalletsConfigured(): boolean {
  return !!(
    process.env.CIRCLE_API_KEY &&
    process.env.CIRCLE_ENTITY_SECRET &&
    (process.env.CIRCLE_WALLET_ID || process.env.CIRCLE_WALLET_SET_ID)
  );
}

/**
 * Execute bridge using Circle Wallets mode (server-side)
 */
export async function executeCircleWalletsBridge(
  request: CircleWalletsBridgeRequest
): Promise<BridgeResult> {
  if (!isCircleWalletsConfigured()) {
    throw new AppError(
      'UNSUPPORTED_ROUTE',
      'Circle Wallets is not configured. Set CIRCLE_API_KEY, CIRCLE_ENTITY_SECRET, and CIRCLE_WALLET_ID environment variables.',
      { debugDetails: { request } }
    );
  }

  try {
    const { fromChain, toChain, amount, currency, recipient, isTestnet = true } = request;

    // Create Circle Wallets adapter with type assertion for API compatibility
    // Use the ESM entry point and keep the optional wallet SDK out of API startup.
    const { createCircleWalletsAdapter } = await import('@circle-fin/adapter-circle-wallets');
    const adapter = createCircleWalletsAdapter({
      apiKey: process.env.CIRCLE_API_KEY!,
      entitySecret: process.env.CIRCLE_ENTITY_SECRET!,
      environment: isTestnet ? 'sandbox' : 'production',
    } as any);

    // Create Bridge Kit instance with type assertion for API compatibility
    const bridgeKit = new BridgeKit({
      environment: isTestnet ? 'sandbox' : 'production',
    } as any);

    // Execute bridge with type assertion for API compatibility
    const result = await (bridgeKit as any).bridge({
      sourceChainId: fromChain,
      destinationChainId: toChain,
      amount,
      sourceToken: currency,
      destinationToken: currency,
      destinationAddress: recipient,
    }) as ExtendedBridgeResult;

    return {
      transferId: result.transferId || `bridge_${Date.now()}`,
      burnTxHash: result.sourceTxHash as Hash | undefined,
      mintTxHash: result.destinationTxHash as Hash | undefined,
      attestation: result.attestation,
      status: result.status === 'completed' ? 'completed' : 'pending',
    };
  } catch (error) {
    throw new AppError('BURN_FAILED', `Bridge failed: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error instanceof Error ? error : undefined,
      debugDetails: { request, error },
    });
  }
}

/**
 * Retry a bridge operation (for attestation/mint failures)
 */
export async function retryCircleWalletsBridge(
  transferId: string,
  request: CircleWalletsBridgeRequest
): Promise<BridgeResult> {
  if (!isCircleWalletsConfigured()) {
    throw new AppError(
      'UNSUPPORTED_ROUTE',
      'Circle Wallets is not configured. Set CIRCLE_API_KEY, CIRCLE_ENTITY_SECRET, and CIRCLE_WALLET_ID environment variables.',
      { debugDetails: { transferId, request } }
    );
  }

  try {
    const { isTestnet = true } = request;

    // Create Circle Wallets adapter with type assertion for API compatibility
    // Use the ESM entry point and keep the optional wallet SDK out of API startup.
    const { createCircleWalletsAdapter } = await import('@circle-fin/adapter-circle-wallets');
    const adapter = createCircleWalletsAdapter({
      apiKey: process.env.CIRCLE_API_KEY!,
      entitySecret: process.env.CIRCLE_ENTITY_SECRET!,
      environment: isTestnet ? 'sandbox' : 'production',
    } as any);

    // Create Bridge Kit instance with type assertion for API compatibility
    const bridgeKit = new BridgeKit({
      environment: isTestnet ? 'sandbox' : 'production',
    } as any);

    // Retry using Bridge Kit's retry method with type assertion
    const result = await (bridgeKit as any).retry({
      transferId,
    }) as ExtendedBridgeResult;

    return {
      transferId: result.transferId || transferId,
      burnTxHash: result.sourceTxHash as Hash | undefined,
      mintTxHash: result.destinationTxHash as Hash | undefined,
      attestation: result.attestation,
      status: result.status === 'completed' ? 'completed' : 'pending',
    };
  } catch (error) {
    throw new AppError('MINT_FAILED', `Retry failed: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error instanceof Error ? error : undefined,
      debugDetails: { transferId, request, error },
    });
  }
}
