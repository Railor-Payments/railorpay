/**
 * Adapter Implementations
 * Real implementations using existing services
 */

import type {
  SettlementAdapter,
  CctpAdapter,
  ChainAdapter,
  CreateSettlementRouteRequest,
  SettlementRoute,
} from "./interfaces.js";
import {
  createSettlementRoute as createRoute,
  estimateSettlementRoute as estimateRoute,
} from "../services/settlementService.js";
import {
  supportsCCTP,
  estimateCCTPBridge,
  initiateCCTPBurn,
  completeCCTPMint,
} from "../services/cctpService.js";
import { verifyTransaction } from "../services/arcService.js";
import { createPublicClient, http, Address, parseUnits } from "viem";

export class SettlementAdapterImpl implements SettlementAdapter {
  async createSettlementRoute(request: CreateSettlementRouteRequest): Promise<SettlementRoute> {
    return await createRoute(request);
  }

  estimateSettlementRoute(
    sourceChainId: number | undefined,
    destinationChainId: number,
    currency: "USDC" | "EURC" | "USYC",
    amount: string,
    isTestnet: boolean
  ): {
    routeType: "same_chain" | "cctp";
    estimatedTime: number;
    estimatedFees: string;
  } {
    return estimateRoute(sourceChainId, destinationChainId, currency, amount, isTestnet);
  }
}

export class CctpAdapterImpl implements CctpAdapter {
  supportsCCTP(chainId: number, currency: "USDC" | "EURC" | "USYC", isTestnet: boolean): boolean {
    return supportsCCTP(chainId, currency, isTestnet);
  }

  estimateCCTPBridge(
    sourceChainId: number,
    destinationChainId: number,
    currency: "USDC" | "EURC" | "USYC",
    isTestnet: boolean,
    useFastTransfer?: boolean
  ): {
    estimatedTime: number;
    estimatedFees: string;
  } {
    return estimateCCTPBridge(sourceChainId, destinationChainId, currency, isTestnet, useFastTransfer);
  }

  async executeBridge(
    sourceChainId: number,
    destinationChainId: number,
    currency: "USDC" | "EURC" | "USYC",
    amount: string,
    recipient: string,
    isTestnet: boolean
  ): Promise<{ burnTxHash: string; mintTxHash?: string | undefined; attestation?: string | undefined; }> {
    // This is a simplified implementation - in practice, the bridge would be initiated
    // by the user's wallet, not the server. This adapter provides the interface.
    const burnResult = await initiateCCTPBurn({
      amount,
      currency,
      fromChainId: sourceChainId,
      toChainId: destinationChainId,
      fromAddress: recipient as Address,
      toAddress: recipient as Address,
      isTestnet,
    });

    // In a real implementation, you would wait for attestation and mint
    // For now, return the burn transaction hash
    return {
      burnTxHash: burnResult.burnTxHash,
      mintTxHash: undefined,
      attestation: undefined,
    };
  }
}

export class ChainAdapterImpl implements ChainAdapter {
  async sendTokens(
    chainId: number,
    tokenAddress: string,
    recipient: string,
    amount: string
  ): Promise<string> {
    // This would require a wallet client with a private key
    // In practice, token transfers are initiated by user wallets
    // This is a placeholder that would need real implementation
    throw new Error(
      "ChainAdapter.sendTokens requires wallet implementation. " +
      "Token transfers should be initiated by user wallets, not the server."
    );
  }

  async getTransactionStatus(chainId: number, txHash: string): Promise<{
    status: "pending" | "confirmed" | "failed";
    blockNumber?: number | undefined;
    confirmations?: number | undefined;
  }> {
    // Use the existing verifyTransaction service
    const result = await verifyTransaction(txHash);
    
    if (result.confirmed) {
      return {
        status: "confirmed",
        blockNumber: result.blockNumber,
        // TransactionStatus doesn't include confirmations, so use default
        confirmations: 1,
      };
    } else if (result.failed) {
      return {
        status: "failed",
      };
    } else {
      return {
        status: "pending",
      };
    }
  }
}

// Export singleton instances
export const settlementAdapter = new SettlementAdapterImpl();
export const cctpAdapter = new CctpAdapterImpl();
export const chainAdapter = new ChainAdapterImpl();
