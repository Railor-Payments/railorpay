/** Minimal receipt shape returned by eth_getTransactionReceipt. */
export interface CheckoutReceipt {
  status: string;
  transactionHash: string;
  blockNumber: string;
  logs: Array<{ address: string; topics: string[]; data: string; removed?: boolean }>;
}

export interface ExpectedTransfer {
  hash: string;
  token: string;
  payer: string;
  recipient: string;
  amount: bigint;
}

export const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export const addressTopic = (address: string) => "0x" + address.toLowerCase().slice(2).padStart(64, "0");

export function hasCheckoutTransfer(receipt: CheckoutReceipt, transfer: ExpectedTransfer): boolean {
  return receipt.status === "0x1" && receipt.transactionHash?.toLowerCase() === transfer.hash.toLowerCase() &&
    Array.isArray(receipt.logs) && receipt.logs.some(log =>
      !log.removed &&
      log.address?.toLowerCase() === transfer.token.toLowerCase() &&
      log.topics?.length === 3 &&
      log.topics[0]?.toLowerCase() === TRANSFER_TOPIC &&
      log.topics[1]?.toLowerCase() === addressTopic(transfer.payer) &&
      log.topics[2]?.toLowerCase() === addressTopic(transfer.recipient) &&
      /^0x[0-9a-fA-F]{64}$/.test(log.data) && BigInt(log.data) === transfer.amount
    );
}
