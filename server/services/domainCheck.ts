import { Resolver } from "node:dns/promises";
import { domainFilePath, domainRecordName, domainRecordValue } from "../../shared/domain.js";
import { publicRequest } from "../lib/publicHttp.js";

export type DomainMethod = "dns" | "file";

async function inDns(domain: string, expected: string) {
  // The second try asks a public resolver, in case ours still remembers that the record was missing.
  for (const servers of [undefined, ["1.1.1.1", "8.8.8.8"]]) {
    const resolver = new Resolver({ timeout: 2500, tries: 1 });
    if (servers) resolver.setServers(servers);
    try {
      const records = await resolver.resolveTxt(domainRecordName(domain));
      if (records.some(parts => parts.join("").trim() === expected)) return true;
    } catch { /* No record yet, or this resolver did not answer. */ }
  }
  return false;
}

async function inFile(domain: string, expected: string) {
  for (const host of [domain, "www." + domain]) {
    try {
      const { status, body } = await publicRequest("https://" + host + domainFilePath, { timeout: 5000, headers: { "User-Agent": "RailorPay-DomainCheck/1.0" } });
      if (status === 200 && body.split(/\r?\n/).some(line => line.trim() === expected)) return true;
    } catch { /* Unreachable or not a public address. */ }
  }
  return false;
}

/** Looks for the merchant's code in both places at once and says where it was found. */
export async function checkDomain(domain: string, token: string): Promise<DomainMethod | null> {
  const expected = domainRecordValue(token);
  const [dns, file] = await Promise.all([inDns(domain, expected), inFile(domain, expected)]);
  return dns ? "dns" : file ? "file" : null;
}
