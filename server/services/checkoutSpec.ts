import { solanaFee, solanaOwner } from "./solanaReceipt.js";
import { isSolana, solanaMint, acceptsSettlement, baseSettlement, isBase } from "../../shared/settlement.js";
import { arcNetworks } from "../../shared/arcNetwork.js";
import { formatUnits, isAddress, parseUnits } from "viem";
import type { Payment } from "../../shared/schema.js";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "../../shared/checkoutFee.js";
import { ARC_CHAIN_ID, EURC_TOKEN_ADDRESS, USDC_TOKEN_ADDRESS } from "../config.js";


const TESTNET_CHAIN_ID = 5042002;
const TOKENS: Record<string, string> = { USDC: USDC_TOKEN_ADDRESS, EURC: EURC_TOKEN_ADDRESS };

export class CheckoutError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function checkoutMetadata(raw: string | null): Record<string, unknown> {
  try {
    const value = JSON.parse(raw ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function checkoutNetwork(isTest: boolean) {
  if (!isTest && ARC_CHAIN_ID !== 5042) {
    throw new CheckoutError(503, "Live checkout requires Arc mainnet configuration.");
  }
  return isTest ? TESTNET_CHAIN_ID : 5042;
}

/** The token contract a payment is made in. */
export function tokenFor(payment: Pick<Payment, "paymentChainId" | "isTest" | "currency">): string {
  const arc = checkoutNetwork(payment.isTest);
  const chainId = payment.paymentChainId ?? arc;
  return isSolana(chainId) ? solanaMint(payment.isTest) : isBase(chainId) ? baseSettlement[chainId].usdc : chainId === ARC_CHAIN_ID
    ? TOKENS[payment.currency] : payment.currency === "USDC" ? "0x3600000000000000000000000000000000000000" : arcNetworks[arc].eurc;
}

export async function getCheckoutSpec(payment: Pick<Payment, "amount" | "currency" | "settlementCurrency" | "paymentChainId" | "paymentAsset" | "isTest" | "merchantWallet" | "metadata"> & Partial<Pick<Payment, "platformFeeWallet">>) {
  const arc = checkoutNetwork(payment.isTest);
  const chainId = payment.paymentChainId ?? arc;
  if (!acceptsSettlement(chainId, payment.isTest, payment.currency, payment.paymentAsset) || payment.settlementCurrency !== payment.currency) {
    throw new CheckoutError(422, "This payment requires a different network or settlement route.");
  }
  const sol = isSolana(chainId);
  const network = sol ? {name: payment.isTest ? "Solana Devnet" : "Solana Mainnet"} : isBase(chainId) ? baseSettlement[chainId] : arcNetworks[arc];
  const tokenAddress = tokenFor(payment);
  if (!tokenAddress || (!sol && !isAddress(tokenAddress))) throw new CheckoutError(503, "Checkout token unavailable.");
  if (!payment.merchantWallet || (sol ? !solanaOwner(payment.merchantWallet) : !isAddress(payment.merchantWallet))) {
    throw new CheckoutError(503, "This checkout has no valid merchant wallet.");
  }

  let amounts: ReturnType<typeof checkoutAmounts>;
  try {
    amounts = checkoutAmounts(payment.amount);
  } catch {
    throw new CheckoutError(422, "This payment has an invalid amount.");
  }
  const { fee, net } = amounts;
  const gross = parseUnits(payment.amount, 6);
  const configuredRate = checkoutMetadata(payment.metadata).merchantFeePercentage;
  const percent = typeof configuredRate === "number" && Number.isFinite(configuredRate) && configuredRate > 0 && configuredRate <= 100
    ? configuredRate : 0;
  const precision = BigInt(100_000_000);
  const surcharge = (gross * BigInt(Math.round(percent * 1_000_000)) + precision / BigInt(2)) / precision;
  const wallet = parseUnits(fee, 6) > BigInt(0)
    ? sol ? payment.platformFeeWallet || solanaFee(payment.isTest) || null : await (payment.platformFeeWallet ? Promise.resolve(payment.platformFeeWallet) : import("./platformFeeService.js").then(service => service.getPlatformFeeWallet())).catch(() => null)
    : null;
  if (parseUnits(fee, 6) > BigInt(0) && (!wallet || (sol ? !solanaOwner(wallet) || wallet === payment.merchantWallet : !isAddress(wallet)))) {
    throw new CheckoutError(503, "Checkout is unavailable while the processing wallet is being configured.");
  }
  return {
    chainId,
    chainName: network.name,
    tokenAddress,
    merchantWallet: payment.merchantWallet,
    totalAmount: formatUnits(gross + surcharge, 6),
    merchantFeeAmount: formatUnits(surcharge, 6),
    platformFeeInfo: {
      wallet,
      rate: PLATFORM_FEE_BPS / 100,
      feeAmount: fee,
      netMerchantAmount: formatUnits(parseUnits(net, 6) + surcharge, 6),
    },
  };
}
