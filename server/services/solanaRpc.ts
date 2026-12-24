/** The only calls checkout and Circle's bridge make from the browser. */
export const SOLANA_METHODS = new Set([
  "getAccountInfo", "getBalance", "getBlockHeight", "getFeeForMessage", "getGenesisHash", "getLatestBlockhash",
  "getMinimumBalanceForRentExemption", "getSignatureStatuses", "getTokenAccountBalance",
  "getTokenAccountsByOwner", "getTransaction", "sendTransaction", "simulateTransaction",
]);
const MAX_REQUEST = 8192;

/** Provider address. It may hold a key, so it must never reach a browser or a log. */
export function solanaRpc(test: boolean): string | undefined {
  return test ? process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com" : process.env.SOLANA_MAINNET_RPC_URL || undefined;
}

export function solanaRequest(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { id, method, params = [] } = body as Record<string, unknown>;
  if (typeof method !== "string" || !SOLANA_METHODS.has(method) || !Array.isArray(params)) return null;
  if (id !== undefined && typeof id !== "string" && typeof id !== "number") return null;
  const request = JSON.stringify({ jsonrpc: "2.0", id: id ?? 1, method, params });
  return request.length <= MAX_REQUEST ? request : null;
}

export async function callSolana(test: boolean, request: string): Promise<{ status: number; body: string }> {
  const url = solanaRpc(test);
  if (!url) throw new Error("Solana is not configured");
  const ask = () => fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: request,
    signal: AbortSignal.timeout(6000), redirect: "error",
  });
  // One more try after a dropped connection. Sending the same signed transaction twice cannot pay twice.
  const response = await ask().catch(ask);
  const body = await response.text();
  const answer = JSON.parse(body);
  // A provider's own refusal (bad key, quota) is not a Solana answer. Keep its text on the server.
  if (response.status !== 429 && (!response.ok || answer?.jsonrpc !== "2.0")) throw new Error("Solana provider answered " + response.status);
  return response.status === 429 ? { status: 429, body: '{"error":"Solana is busy. Try again shortly."}' } : { status: 200, body };
}
