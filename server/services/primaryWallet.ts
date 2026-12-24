import { and, eq, ne, sql } from "drizzle-orm";
import { requireDb } from "../db.js";
import { apiKeys, businessWalletAddresses, merchantProfiles, merchants, users } from "../../shared/schema.js";

/**
 * Make a wallet the merchant has just signed with their main wallet.
 * Sign-in, the public profile and saved wallets are all stored under the main wallet, so they move with it.
 */
export async function movePrimaryWallet(merchantId: string, savedWalletId: string, next: string) {
  return requireDb().transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${next}))`);
    const [merchant] = await tx.select({ id: merchants.id, userId: merchants.userId, wallet: merchants.walletAddress })
      .from(merchants).where(eq(merchants.id, merchantId)).for("update");
    if (!merchant?.wallet) return "missing" as const;
    const current = merchant.wallet.toLowerCase();
    if (current === next) return "same" as const;

    const [taken] = await tx.select({ id: merchants.id }).from(merchants)
      .where(and(eq(sql`lower(${merchants.walletAddress})`, next), ne(merchants.id, merchantId))).limit(1);
    const [login] = await tx.select({ id: users.id }).from(users).where(eq(users.email, next + "@wallet.local")).limit(1);
    const [profile] = await tx.select({ wallet: merchantProfiles.walletAddress }).from(merchantProfiles).where(eq(merchantProfiles.walletAddress, next)).limit(1);
    if (taken || profile || (login && login.id !== merchant.userId)) return "taken" as const;

    // The old main wallet takes the saved slot, so the merchant can switch back.
    const [slot] = await tx.update(businessWalletAddresses).set({ paymentWalletAddress: current })
      .where(and(eq(businessWalletAddresses.id, savedWalletId), eq(businessWalletAddresses.walletAddress, current), eq(businessWalletAddresses.paymentWalletAddress, next)))
      .returning({ id: businessWalletAddresses.id });
    if (!slot) return "missing" as const;
    await tx.update(businessWalletAddresses).set({ walletAddress: next }).where(eq(businessWalletAddresses.walletAddress, current));
    await tx.update(merchantProfiles).set({ walletAddress: next }).where(eq(merchantProfiles.walletAddress, current));
    await tx.update(apiKeys).set({ walletAddress: next }).where(eq(sql`lower(${apiKeys.walletAddress})`, current));
    // Wallet accounts sign in with their main wallet. Email accounts keep their email.
    await tx.update(users).set({ email: next + "@wallet.local" }).where(and(eq(users.id, merchant.userId), eq(users.email, current + "@wallet.local")));
    await tx.update(merchants).set({ walletAddress: next }).where(eq(merchants.id, merchantId));
    return "moved" as const;
  });
}
