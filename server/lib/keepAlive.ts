/**
 * Lets work finish after the response was sent. Vercel freezes a function once it has answered unless
 * the work is registered here. This reads the same request context as waitUntil in @vercel/functions,
 * without its command-line dependencies. Elsewhere the process simply keeps running.
 */
export function keepAlive(work: Promise<unknown>) {
  const holder = globalThis as { [key: symbol]: { get?: () => { waitUntil?: (work: Promise<unknown>) => void } | undefined } | undefined };
  holder[Symbol.for("@vercel/request-context")]?.get?.()?.waitUntil?.(work);
}
