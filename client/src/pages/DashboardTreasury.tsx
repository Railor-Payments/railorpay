import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, RefreshCw, Wallet } from "lucide-react";
import type { Payment, TreasuryBalance } from "@shared/schema";
import { Page } from "@/components/desk/Page";
import { Scene } from "@/components/desk/Scene";
import { Amount, Blank, Pane, Roll, Status } from "@/components/desk/parts";
import { TokenLogo } from "@/components/TokenLogo";
import { Button } from "@/components/ui/button";
import { useTestMode } from "@/hooks/useTestMode";
import { apiRequest } from "@/lib/queryClient";

export default function DashboardTreasury() {
  const { testMode } = useTestMode();
  const [isRebalancing, setIsRebalancing] = useState(false);

  const { data: payments = [], isLoading, refetch: refetchPayments } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });

  const { data: treasuryBalances = [], refetch: refetchBalances } = useQuery<TreasuryBalance[]>({
    queryKey: ["/api/treasury"],
    staleTime: 10 * 1000, // 10 seconds - balances change more frequently
    gcTime: 2 * 60 * 1000, // 2 minutes
  });

  // Filter payments by test mode
  const filteredPayments = payments.filter((p) => 
    p.isTest === testMode || p.isTest === undefined
  );

  // Get USDC balance from treasury (more accurate)
  const usdcBalance = treasuryBalances.find((b) => b.currency === "USDC");
  const availableBalance = usdcBalance ? parseFloat(usdcBalance.balance) : 0;

  // Calculate incoming (pending) vs available (confirmed)
  const confirmedPayments = filteredPayments.filter((p) => p.status === "confirmed");
  const pendingPayments = filteredPayments.filter((p) => p.status === "pending" || p.status === "created");
  
  // Fallback: calculate from payments if treasury balance not available
  const calculatedBalance = confirmedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
  const displayBalance = availableBalance > 0 ? availableBalance : calculatedBalance;
  const incomingBalance = pendingPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

  const handleRebalance = async () => {
    setIsRebalancing(true);
    try {
      await apiRequest("POST", "/api/treasury/rebalance", {});
      await refetchBalances();
      await refetchPayments();
    } catch (error) {
      console.error("Failed to rebalance:", error);
    } finally {
      setIsRebalancing(false);
    }
  };

  const eurc = treasuryBalances.find((b) => b.currency === "EURC");
  const eurcBalance = eurc ? parseFloat(eurc.balance) : 0;

  return <Page title="Balances" actions={<Button variant="outline" onClick={handleRebalance} disabled={isRebalancing}><RefreshCw className={isRebalancing ? "animate-spin" : ""}/>{isRebalancing ? "Syncing…" : "Sync balance"}</Button>}>
    <Scene art="lamps" at="80% 60%" className="purse" aria-label="Balances">
      <div>
        <p><TokenLogo currency="USDC" size={22}/>USDC</p>
        <div className="purse-sum"><Roll value={displayBalance}/></div>
        <dl><div><dt>Available</dt><dd><Amount value={displayBalance} currency="USDC" logo={false}/></dd></div><div><dt>Incoming</dt><dd><Amount value={incomingBalance} currency="USDC" logo={false}/></dd></div></dl>
      </div>
      <div>
        <p><TokenLogo currency="EURC" size={22}/>EURC</p>
        <div className="purse-sum"><Roll value={eurcBalance}/></div>
        <dl><div><dt>Network</dt><dd>{testMode ? "Arc Testnet" : "Arc"}</dd></div></dl>
      </div>
    </Scene>

    <Pane title="Move USDC to another network" note="Between Arc, Base and Ethereum, or in from Solana, with Circle CCTP. You see the estimated fees before you confirm in your wallet."
      action={<Button asChild variant="outline"><Link href="/dashboard/bridge">Bridge USDC</Link></Button>}/>

    <Pane title="Recent activity" flush action={<Link href="/dashboard/transactions" className="pane-link">View all<ArrowUpRight/></Link>}>
      {!isLoading && filteredPayments.length === 0
        ? <Blank icon={Wallet} title="No activity yet" action={{ label: "Create payment link", href: "/dashboard/payment-links#new" }}>Confirmed payments add to these balances.</Blank>
        : <div className="rows">{filteredPayments.slice(0, 5).map(payment => <Link key={payment.id} href={`/dashboard/payments/${payment.id}`} className="row">
            <span><b>{payment.description || "Payment"}</b><br/><small>{new Date(payment.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{payment.conversionPath?.includes("CCTP") ? " · CCTP" : ""}{payment.settlementCurrency && payment.settlementCurrency !== payment.currency ? ` · Settles in ${payment.settlementCurrency}` : ""}</small></span>
            <Status value={payment.status}/>
            <Amount value={payment.amount} currency={payment.currency}/>
          </Link>)}</div>}
    </Pane>
  </Page>;
}
