import { useState } from "react";
import { Link } from "wouter";
import { useDisconnect } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { Crown, LogOut, MoreHorizontal, UserPlus, Wallet } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useMerchantProfile } from "@/hooks/useMerchantProfile";
import { apiRequest } from "@/lib/queryClient";
import { shortAddress } from "@/lib/payment-display";

/** Who is signed in, with premium, referrals and sign out behind it. */
export function Account() {
  const { user } = useAuth();
  const { walletAddress } = useMerchantProfile();
  const { disconnect } = useDisconnect();
  const cache = useQueryClient();
  const [error, setError] = useState(false);

  async function logout(wallet = false) {
    try {
      await apiRequest("POST", "/api/auth/logout", {});
      disconnect();
      cache.clear();
      sessionStorage.setItem("logout", "true");
      location.assign(wallet ? "/login?method=wallet" : "/login");
    } catch { setError(true); }
  }

  const email = user?.email?.endsWith("@wallet.local") ? null : user?.email;
  // The business has its own switch at the top. This is the person.
  const name = email ? user?.name || email : walletAddress ? shortAddress(walletAddress) : "My account";
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger className="desk-account" aria-label="Account menu">
        <i>{email ? name[0].toUpperCase() : <Wallet/>}</i>
        <span><b>{name}</b><small>{email || "Signed in with a wallet"}</small></span>
        <MoreHorizontal/>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-56">
        <DropdownMenuItem asChild><Link href="/dashboard/premium"><Crown/>Premium</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/dashboard/invites"><UserPlus/>Referrals</Link></DropdownMenuItem>
        {!email && <DropdownMenuItem onSelect={() => void logout(true)}><Wallet/>Switch wallet</DropdownMenuItem>}
        <DropdownMenuItem data-testid="button-logout" onSelect={() => void logout()}><LogOut/>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {error && <small className="desk-account-error" role="alert">Sign out failed. Try again.</small>}
  </>;
}
