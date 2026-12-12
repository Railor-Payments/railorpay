import { TokenLogo } from "@/components/TokenLogo";
import WalletBridge from "@/components/WalletBridge";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { DashboardHeader } from "@/components/DashboardHeader";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useTestMode } from "@/hooks/useTestMode";

export default function DashboardBridge(){
  const {testMode,canUseLiveMode}=useTestMode();
  const {address}=useAccount();
  return <SidebarProvider><div className="flex h-screen w-full">
    <DashboardSidebar/><div className="flex flex-col flex-1 overflow-hidden">
      <DashboardHeader title="Bridge USDC" subtitle="Circle CCTP" showSearch={false}/>
      <main className="flex-1 overflow-auto p-4"><section className="rp-bridge">
        <p className="pay-label">{testMode?"Testnet":"Mainnet · Real funds"} / Circle CCTP</p>
        <h2 className="text-3xl font-semibold tracking-tight flex items-center gap-3"><TokenLogo currency="USDC" size={34}/>Move USDC</h2>
        <p className="text-sm">Move collected USDC to your own Base, Solana or Arc wallet. You approve each transfer. EURC stays on Arc.</p>
        <ConnectButton showBalance={false}/>
        {!testMode&&!canUseLiveMode?<p>Activate your business to use mainnet.</p>:address&&<WalletBridge key={address+testMode} address={address} test={testMode}/>}
      </section></main>
    </div>
  </div></SidebarProvider>
}