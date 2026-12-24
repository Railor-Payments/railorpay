import { Buffer } from "buffer";

/** index.html leaves a stand-in Buffer for wallet scripts. Solana's libraries need the real one. */
export function realBuffer() {
  const current = globalThis.Buffer as unknown as { alloc?: unknown } | undefined;
  if (typeof current?.alloc !== "function") globalThis.Buffer = Buffer;
}
