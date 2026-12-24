import { createPublicClient, http, verifyMessage, type Address, type Hex } from "viem";
import { checkoutRpc } from "./arcService.js";

/** Did this wallet sign one of these messages? Works for ordinary wallets and smart-contract wallets. */
export async function signedByPayer(chainId: number, address: string, messages: string[], signature: string): Promise<boolean> {
  const signed = { address: address as Address, signature: signature as Hex };
  for (const message of messages) if (await verifyMessage({ ...signed, message }).catch(() => false)) return true;
  // Smart-contract wallets have no key of their own. Their contract answers for them.
  const client = createPublicClient({ transport: http(checkoutRpc(chainId), { timeout: 8000, retryCount: 1 }) });
  const contract = signature.length > 132 || !!(await client.getCode({ address: signed.address }).catch(() => undefined));
  if (!contract) return false;
  for (const message of messages) if (await client.verifyMessage({ ...signed, message }).catch(() => false)) return true;
  return false;
}
