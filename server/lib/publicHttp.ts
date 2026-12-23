import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/**
 * Requests to addresses that merchants type in (webhooks, domain checks).
 * They may only reach the public internet, never this server or its private network.
 */
const blocked = new net.BlockList();
for (const [range, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(range, bits, "ipv4");
for (const [range, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) blocked.addSubnet(range, bits, "ipv6");
const global6 = new net.BlockList();
global6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  // Only global unicast. This also refuses loopback, link-local, private and IPv4-mapped forms.
  if (family === 6) return global6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  return false;
}

export class BlockedAddress extends Error {
  constructor() { super("This address is not on the public internet."); }
}

/** The socket connects to exactly the addresses checked here, so DNS cannot change between check and use. */
const publicLookup = ((host: string, options: dns.LookupOptions, done: (error: Error | null, ...result: any[]) => void) => {
  dns.lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    const list = found as unknown as dns.LookupAddress[];
    if (!list.length || list.some(item => !isPublicAddress(item.address))) return done(new BlockedAddress());
    if (options.all) return done(null, list);
    done(null, list[0].address, list[0].family);
  });
}) as net.LookupFunction;

const localPreview = () => process.env.LOCAL_PREVIEW === "1" && process.env.NODE_ENV !== "production";

/** Why a URL cannot be used, or null when it can. */
export function publicUrlProblem(raw: unknown): string | null {
  let url: URL;
  try { url = new URL(String(raw)); } catch { return "Enter a full address that starts with https://."; }
  if (localPreview() && /^https?:$/.test(url.protocol)) return null;
  if (url.protocol !== "https:") return "Use an https:// address.";
  if (url.username || url.password) return "Remove the username and password from the address.";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) ? !isPublicAddress(host) : !host.includes(".")) return "This address is not on the public internet.";
  return null;
}

export function publicRequest(raw: string, options: { method?: string; headers?: Record<string, string>; body?: string; timeout?: number; maxBytes?: number } = {}) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    if (publicUrlProblem(raw)) return reject(new BlockedAddress());
    const url = new URL(raw), max = options.maxBytes ?? 4096;
    const request = (url.protocol === "http:" ? http : https).request(url, {
      method: options.method ?? "GET",
      headers: { ...options.headers, ...(options.body === undefined ? {} : { "Content-Length": String(Buffer.byteLength(options.body)) }) },
      agent: false,
      lookup: localPreview() ? undefined : publicLookup,
      signal: AbortSignal.timeout(options.timeout ?? 5000),
    }, response => {
      // Redirects are not followed: the first answer is the answer.
      const parts: Buffer[] = [];
      let size = 0;
      const finish = () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(parts).subarray(0, max).toString("utf8") });
      response.on("data", (part: Buffer) => { parts.push(part); size += part.length; if (size >= max) { finish(); response.destroy(); } });
      response.on("end", finish);
      response.on("error", reject);
    });
    request.on("error", reject);
    request.end(options.body);
  });
}
