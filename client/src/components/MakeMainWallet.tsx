import { useState } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import { ConnectWalletButtonCustom } from "./ConnectWalletButton";

type Props = { id: string; address: string; done: () => void };

/** The main wallet receives payments and signs in, so its owner has to sign before the change. */
export function MakeMainWallet(props: Props) {
  const { isReady } = useWalletProviderReady();
  return isReady ? <Sign {...props}/> : <Button variant="outline" size="sm" disabled>Make main</Button>;
}

function Sign({ id, address, done }: Props) {
  const { address: connected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const matches = connected?.toLowerCase() === address.toLowerCase();

  async function change() {
    setBusy(true);
    try {
      const { message } = await (await apiRequest("POST", "/api/auth/wallet-challenge", { address, primary: id })).json();
      const signature = await signMessageAsync({ message, account: address as `0x${string}` });
      await apiRequest("POST", `/api/business/wallet-addresses/${id}/set-primary`, { signature });
      toast({ title: "Main wallet changed", description: "New payments arrive here. If you signed in with the old main wallet, sign in with this one from now on." });
      done();
    } catch (error) {
      const text = error instanceof Error ? error.message.split("\n")[0] : "";
      const server = /\{"error":"([^"]+)"/.exec(text)?.[1];
      toast({ title: "Main wallet not changed", description: server ?? (/reject|denied/i.test(text) ? "You declined the message." : "Try again."), variant: "destructive" });
    } finally { setBusy(false); }
  }

  return <ConnectWalletButtonCustom>{({ openConnectModal, openAccountModal }: { openConnectModal: () => void; openAccountModal: () => void }) =>
    <Button variant="outline" size="sm" disabled={busy} onClick={matches ? () => void change() : connected ? openAccountModal : openConnectModal}>
      {busy ? "Check your wallet…" : matches ? "Make main" : "Connect to make main"}
    </Button>}</ConnectWalletButtonCustom>;
}
