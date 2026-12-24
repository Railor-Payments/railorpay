import { baseSettlement, isBase } from "../../shared/settlement.js";
import { arcNetworks } from "../../shared/arcNetwork.js";
/**
 * ARC Testnet Transaction Service
 * Handles ARC chain interactions: RPC calls, transaction verification, explorer links
 */

import { addressTopic, hasCheckoutTransfer, TRANSFER_TOPIC, type CheckoutReceipt, type ExpectedTransfer } from "./checkoutReceipt.js";

import { arcRpc, ARC_CHAIN_ID, ARC_RPC_URL, ARC_EXPLORER_URL as ARC_EXPLORER_BASE_URL } from "../config.js";

// Helper to make RPC calls with SSL error handling
async function rpcCall(method: string, params: any[], allowInsecureFallback = true, rpcUrl = ARC_RPC_URL): Promise<any> {
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      signal: AbortSignal.timeout(8_000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method,
        params,
        id: 1,
      }),
    });
    return await response.json();
  } catch (error: any) {
    // Handle SSL certificate errors
    if (allowInsecureFallback && (error.code === "SELF_SIGNED_CERT_IN_CHAIN" || error.message?.includes("certificate"))) {
      console.warn(`SSL certificate error for ${ARC_RPC_URL}, using fallback`);
      // For development/testnet, we can use a workaround
      // In production, ensure proper certificates are used
      if (process.env.NODE_ENV !== "production" || process.env.ALLOW_SELF_SIGNED_CERTS === "true") {
        // Use https module directly with rejectUnauthorized: false
        const https = await import("https");
        const url = new URL(ARC_RPC_URL);
        return new Promise((resolve, reject) => {
          const options = {
            hostname: url.hostname,
            port: url.port || 443,
            path: url.pathname,
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            rejectUnauthorized: false, // Only for development/testnet
          };
          
          const req = https.request(options, (res) => {
            let data = "";
            res.on("data", (chunk) => { data += chunk; });
            res.on("end", () => {
              try {
                resolve(JSON.parse(data));
              } catch (e) {
                reject(e);
              }
            });
          });
          
          req.on("error", reject);
          req.write(JSON.stringify({
            jsonrpc: "2.0",
            method,
            params,
            id: 1,
          }));
          req.end();
        });
      }
    }
    throw error;
  }
}

export function checkoutRpc(chainId: number): string {
  return chainId === 8453 ? process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org"
    : chainId === 84532 ? process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org"
    : arcRpc(chainId === 5042 || chainId === 5042002 ? chainId : ARC_CHAIN_ID);
}

/** True when this network's RPC answers for the network it should. */
export async function networkAnswers(chainId: number): Promise<boolean> {
  const { result } = await rpcCall("eth_chainId", [], false, checkoutRpc(chainId));
  if (!result) throw new Error("No chain ID returned");
  return Number(result) === chainId;
}

export async function checkoutBlock(chainId: number): Promise<number> {
  const { result } = await rpcCall("eth_blockNumber", [], false, checkoutRpc(chainId));
  if (!/^0x[0-9a-f]+$/i.test(result)) throw new Error("Latest block unavailable");
  return Number(result);
}

/** Did this transaction send exactly this amount of a token to the customer? Any wallet may send a refund. */
export async function verifyRefundTransfer(chainId: number, hash: string, token: string, customer: string, amount: bigint) {
  const { result: receipt, error } = await rpcCall("eth_getTransactionReceipt", [hash], false, checkoutRpc(chainId));
  if (error) throw new Error("Refund receipt lookup failed");
  if (!receipt) return { state: "pending" } as const;
  const sent = receipt.status === "0x1" && (receipt as CheckoutReceipt).logs.some(log => !log.removed &&
    log.address?.toLowerCase() === token.toLowerCase() && log.topics?.length === 3 &&
    log.topics[0].toLowerCase() === TRANSFER_TOPIC && log.topics[1].toLowerCase() !== addressTopic(customer) &&
    log.topics[2].toLowerCase() === addressTopic(customer) && /^0x[0-9a-f]{64}$/i.test(log.data) && BigInt(log.data) === amount);
  if (!sent) return { state: "invalid" } as const;
  const { result: block } = await rpcCall("eth_getBlockByNumber", [receipt.blockNumber, false], false, checkoutRpc(chainId));
  if (!block?.timestamp) throw new Error("Refund block time is unavailable");
  return { state: "verified", timestamp: new Date(Number(block.timestamp) * 1000) } as const;
}

/** The network has recorded this transaction as failed. */
export async function transferFailed(chainId: number, hash: string): Promise<boolean> {
  const { result } = await rpcCall("eth_getTransactionReceipt", [hash], false, checkoutRpc(chainId));
  return result?.status === "0x0";
}

/** Successful token transfers of exactly this amount, oldest first, within 9,000 blocks of a start. */
export async function findCheckoutTransfers(chainId: number, transfer: Omit<ExpectedTransfer, "hash">, fromBlock: number): Promise<string[]> {
  const latest = await checkoutBlock(chainId);
  const { result, error } = await rpcCall("eth_getLogs", [{
    address: transfer.token, topics: [TRANSFER_TOPIC, addressTopic(transfer.payer), addressTopic(transfer.recipient)],
    fromBlock: "0x" + fromBlock.toString(16), toBlock: "0x" + Math.min(latest, fromBlock + 9000).toString(16),
  }], false, checkoutRpc(chainId));
  if (error || !Array.isArray(result)) throw new Error("Transfer lookup failed");
  return result.filter(log => !log.removed && /^0x[0-9a-f]{64}$/i.test(log.data) && BigInt(log.data) === transfer.amount)
    .map(log => String(log.transactionHash).toLowerCase());
}

export async function verifyCheckoutTransfers(chainId: number, transfers: ExpectedTransfer[]) {
  const rpc = checkoutRpc(chainId);
  const network = await rpcCall("eth_chainId", [], false, rpc);
  if (Number(network.result) !== chainId) throw new Error("Checkout RPC returned the wrong chain");

  const head = isBase(chainId) ? await rpcCall("eth_blockNumber", [], false, rpc) : null;
  if (isBase(chainId) && !head?.result) throw new Error("Base head unavailable");
  return Promise.all(transfers.map(async transfer => {
    const response = await rpcCall("eth_getTransactionReceipt", [transfer.hash], false, rpc);
    if (response.error) throw new Error("Checkout receipt lookup failed");
    const receipt = response.result as CheckoutReceipt | null;
    if (!receipt) return { state: "pending" } as const;
    if (!hasCheckoutTransfer(receipt, transfer)) return { state: "invalid" } as const;

    if (!/^0x[0-9a-f]+$/i.test(receipt.blockNumber)) throw new Error("Checkout receipt has no block number");
    const block = await rpcCall("eth_getBlockByNumber", [receipt.blockNumber, false], false, rpc);
    if (isBase(chainId) && (BigInt(head.result) < BigInt(receipt.blockNumber) + BigInt(5) ||
        !block.result?.hash || block.result.hash !== (receipt as CheckoutReceipt & {blockHash?:string}).blockHash)) {
      return { state: "pending" } as const;
    }
    const timestamp = new Date(Number(block.result?.timestamp) * 1000);
    if (!Number.isFinite(timestamp.getTime())) throw new Error("Checkout block time is unavailable");
    return { state: "verified", timestamp } as const;
  }));
}

export interface TransactionStatus {
  confirmed: boolean;
  failed: boolean;
  blockNumber?: number;
  blockHash?: string;
  error?: string;
}

/**
 * Get ARC chain configuration
 */
export function getArcChainConfig() {
  return {
    chainId: ARC_CHAIN_ID,
    rpcUrl: ARC_RPC_URL,
    explorerUrl: `${ARC_EXPLORER_BASE_URL}/tx`,
  };
}

/**
 * Verify a transaction on ARC testnet by txHash
 * Returns transaction status and confirmation details
 */
export async function verifyTransaction(txHash: string): Promise<TransactionStatus> {
  try {
    const data = await rpcCall("eth_getTransactionReceipt", [txHash]);

    if (data.error) {
      return {
        confirmed: false,
        failed: true,
        error: data.error.message || "Transaction not found",
      };
    }

    if (!data.result) {
      // Transaction not yet mined
      return {
        confirmed: false,
        failed: false,
      };
    }

    const receipt = data.result;
    const status = receipt.status === "0x1";

    return {
      confirmed: status,
      failed: !status,
      blockNumber: parseInt(receipt.blockNumber, 16),
      blockHash: receipt.blockHash,
      error: status ? undefined : "Transaction reverted",
    };
  } catch (error) {
    console.error("Error verifying transaction:", error);
    return {
      confirmed: false,
      failed: true,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get transaction details (nonce, gas, etc.)
 */
export async function getTransactionDetails(txHash: string) {
  try {
    const data = await rpcCall("eth_getTransactionByHash", [txHash]);
    return data.result || null;
  } catch (error) {
    console.error("Error getting transaction details:", error);
    return null;
  }
}

/**
 * Get block timestamp from block number
 */
export async function getBlockTimestamp(blockNumber: number): Promise<Date | null> {
  try {
    const data = await rpcCall("eth_getBlockByNumber", [`0x${blockNumber.toString(16)}`, false]);
    if (data.result && data.result.timestamp) {
      const timestamp = parseInt(data.result.timestamp, 16);
      return new Date(timestamp * 1000);
    }
    return null;
  } catch (error) {
    console.error("Error getting block timestamp:", error);
    return null;
  }
}

/**
 * Generate explorer link for a transaction
 */
export function getExplorerLink(txHash: string, isTest = ARC_CHAIN_ID === 5042002, id?:number|null): string {
  if (id===101 || id===103) return "https://explorer.solana.com/tx/"+txHash+(isTest?"?cluster=devnet":"");
  if (isBase(id)) return baseSettlement[id].explorer + "/tx/" + txHash;
  // ArcScan uses format: https://testnet.arcscan.app/tx/{txHash}
  // Ensure txHash doesn't have leading/trailing slashes
  const cleanTxHash = txHash.trim();
  const explorer = isTest === (ARC_CHAIN_ID === 5042002) ? ARC_EXPLORER_BASE_URL : arcNetworks[isTest ? 5042002 : 5042].explorer;
  return `${explorer}/tx/${cleanTxHash}`;
}

/**
 * Validate wallet address format (ARC uses same format as Ethereum)
 */
export function isValidWalletAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

/**
 * Format amount for ARC chain (convert to wei/smallest unit)
 * For USDC, typically 6 decimals
 */
export function formatAmount(amount: string, decimals: number = 6): string {
  const num = parseFloat(amount);
  const multiplier = Math.pow(10, decimals);
  return Math.floor(num * multiplier).toString();
}


