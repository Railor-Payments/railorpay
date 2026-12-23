const reserved = new Set(["localhost", "local", "internal", "test", "example", "invalid", "onion", "arpa", "lan", "home", "corp"]);

/** Turns "https://www.Acme.com/pricing" into "acme.com". Returns null for anything that is not a public domain. */
export function normalizeDomain(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text || text.length > 300) return null;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text); } catch { return null; }
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\.(?=[^.]+\.)/, "");
  if (host.length > 253) return null;
  const labels = host.split(".");
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  const top = labels[labels.length - 1];
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(top) || reserved.has(top)) return null;
  return host;
}

export const domainRecordName = (domain: string) => "_railorpay." + domain;
export const domainFilePath = "/.well-known/railorpay.txt";
export const domainRecordValue = (token: string) => "railorpay-verify=" + token;
