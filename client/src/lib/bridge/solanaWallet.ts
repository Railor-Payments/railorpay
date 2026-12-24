/** Same-origin address. The server adds the provider key. */
export const solanaRpcUrl = (test: boolean) => window.location.origin + "/api/solana/" + (test ? "test" : "live") + "/rpc";

export function solanaWallet<T extends { signTransaction?: unknown }>(): T | undefined {
  const injected = window as Window & { phantom?: { solana?: T }; solflare?: T; solana?: T };
  return [injected.phantom?.solana, injected.solflare, injected.solana].find(wallet => !!wallet?.signTransaction);
}

/** Opens a checkout inside a wallet app, for phones whose browser has no Solana wallet. */
export function solanaApps(page: string) {
  const url = encodeURIComponent(page), ref = encodeURIComponent(new URL(page).origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${url}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` },
  ];
}
