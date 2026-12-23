import { useState, useEffect, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";

interface ConnectButtonCustomProps {
  children: (props: any) => ReactNode;
}

/** RainbowKit loads only when the wallet providers are ready, so pages stay light until then. */
export function ConnectWalletButtonCustom({ children }: ConnectButtonCustomProps) {
  const { isReady } = useWalletProviderReady();
  const [Custom, setCustom] = useState<any>(null);

  useEffect(() => {
    if (!isReady) return;
    import("@rainbow-me/rainbowkit").then(mod => setCustom(() => mod.ConnectButton.Custom));
  }, [isReady]);

  if (!isReady || !Custom) return <div className="wait-bar !h-12 w-full" role="status" aria-label="Loading wallet options"/>;
  return <Custom>{children}</Custom>;
}

/** Connect, switch network, or show the connected address: one button for all three. */
export function ConnectWalletButton({ label = "Connect wallet", className = "" }: { label?: string; className?: string }) {
  return <ConnectWalletButtonCustom>{({ account, chain, mounted, openConnectModal, openAccountModal, openChainModal }) => {
    if (!account) return <button type="button" className={"btn " + className} disabled={!mounted} onClick={openConnectModal}>{label}<ArrowRight size={18}/></button>;
    if (chain?.unsupported) return <button type="button" className={"btn btn-line " + className} onClick={openChainModal}>Switch network</button>;
    return <button type="button" className={"btn btn-line " + className} onClick={openAccountModal}>{chain?.hasIcon && chain.iconUrl && <img src={chain.iconUrl} alt="" width="20" height="20"/>}<span className="mono">{account.displayName}</span></button>;
  }}</ConnectWalletButtonCustom>;
}
