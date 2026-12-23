import { useAccount } from "wagmi";
import WalletBridge from "@/components/WalletBridge";
import { ConnectWalletButton } from "@/components/ConnectWalletButton";
import { Page } from "@/components/desk/Page";
import { Scene } from "@/components/desk/Scene";
import { useTestMode } from "@/hooks/useTestMode";

export default function DashboardBridge() {
  const { testMode, canUseLiveMode } = useTestMode();
  const { address } = useAccount();
  const closed = !testMode && !canUseLiveMode;
  return <Page title="Bridge USDC">
    <Scene art="switch" at="60% 50%" className="bridge-scene">
      <div className="bridge-words">
        <h2>Move USDC between networks.</h2>
        <p>Send collected USDC to your own Base, Solana or Arc wallet with Circle CCTP. You approve each transfer. EURC stays on Arc.</p>
        <span className="lamp" data-tone={testMode ? "wait" : "ok"}>{testMode ? "Testnet funds" : "Mainnet, real funds"}</span>
      </div>
      <div className="bridge-panel">
        {closed ? <p>Activate your business to use mainnet.</p>
          : address ? <WalletBridge key={address + testMode} address={address} test={testMode}/>
          : <div className="bridge-connect"><b>Connect the wallet that holds your USDC</b><p>Railor Pay reads its balance and prepares the transfer. Nothing moves until you sign.</p></div>}
        <ConnectWalletButton/>
      </div>
    </Scene>
  </Page>;
}
