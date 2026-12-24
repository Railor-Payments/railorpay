import { and, eq, inArray, or } from "drizzle-orm";
import { requireDb } from "../db.js";
import { blocklist } from "../../shared/schema.js";

/** An administrator has stopped this business, or one of the wallets it receives on. */
export async function isBlocked(merchantId: string, ...wallets: Array<string | null | undefined>): Promise<boolean> {
  // The admin form saves every value in lower case.
  const known = wallets.filter((wallet): wallet is string => !!wallet).map(wallet => wallet.toLowerCase());
  const [entry] = await requireDb().select({ id: blocklist.id }).from(blocklist).where(or(
    and(eq(blocklist.type, "merchant"), eq(blocklist.value, merchantId.toLowerCase())),
    known.length ? and(eq(blocklist.type, "wallet"), inArray(blocklist.value, known)) : undefined,
  )).limit(1);
  return !!entry;
}

export const BLOCKED = "This business cannot take payments right now. Contact support@railor.xyz.";
