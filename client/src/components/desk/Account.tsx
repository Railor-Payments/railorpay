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
  const { user, merchant } = useAuth();
  const { displayName, walletAddress, logoUrl } = useMerchantProfile();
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
  const name = displayName.startsWith("0x") || displayName === "Merchant" ? email ? user?.name : "My workspace" : displayName;
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger className="desk-account" aria-label="Account menu">
        {logoUrl ? <img src={logoUrl} alt=""/> : <i>{name?.[0]?.toUpperCase() || "R"}</i>}
        <span><b>{name}</b><small>{email || (walletAddress ? shortAddress(walletAddress) : merchant?.name)}</small></span>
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
