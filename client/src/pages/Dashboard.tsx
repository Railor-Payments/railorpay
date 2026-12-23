import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowUpRight, FileText, Link2, QrCode, Terminal } from "lucide-react";
import type { Payment } from "@shared/schema";
import { MerchantSetup } from "@/components/MerchantSetup";
import { PaymentsTable } from "@/components/PaymentsTable";
import { CreatePaymentDialog } from "@/components/CreatePaymentDialog";
import { TokenLogo } from "@/components/TokenLogo";
import { SleeperChart } from "@/components/rail/SleeperChart";
import { Track } from "@/components/rail/Track";
import { Page } from "@/components/desk/Page";
import { Scene } from "@/components/desk/Scene";
import { Amount, Blank, Failed, Figures, Pane, Roll, money } from "@/components/desk/parts";
import { useTestMode } from "@/hooks/useTestMode";

const launch = [
  { title: "Payment link", icon: Link2, href: "/dashboard/payment-links#new" },
  { title: "Invoice", icon: FileText, href: "/dashboard/invoices#new" },
  { title: "QR code", icon: QrCode, href: "/dashboard/qr-codes#new" },
  { title: "API access", icon: Terminal, href: "/developers/api-keys" },
];

export default function Dashboard() {
  const { testMode } = useTestMode();

  const [asset,setAsset] = useState("USDC");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // Debounce search input to reduce re-renders
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 150);
    return () => clearTimeout(timer);
  }, [search]);
  const { data: payments = [], isLoading, isError, refetch } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
    staleTime: 2 * 60 * 1000, // 2 minutes - longer cache for faster reload
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev, // Show stale data instantly while refetching
  });

  // Fetch fee earnings (non-blocking - don't wait for it to render dashboard)
  interface FeeEarnings {
    earningsByCurrency: Record<string, { total: string; entries: any[] }>;
    totalEntries: number;
  }

  const { data: feeEarnings, isLoading: isLoadingFees, isError: feesError } = useQuery<FeeEarnings>({
    queryKey: ["/api/payouts/fee-earnings"],
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: 1,
    placeholderData: (prev) => prev,
  });

  // Filter payments by test mode - memoized to prevent recalculation
  const filteredPayments = useMemo(() =>
    payments.filter((p) =>
      (p.isTest === testMode || p.isTest === undefined) && p.currency === asset // Support legacy payments
    ), [payments, testMode, asset]
  );

  // Calculate metrics - memoized to prevent recalculation
  const confirmedPayments = useMemo(() =>
    filteredPayments.filter((p) => p.status === "confirmed"),
    [filteredPayments]
  );

  const totalVolume = useMemo(() =>
    confirmedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0),
    [confirmedPayments]
  );

  // Calculate average settlement time (from confirmed payments with settlementTime)
  const avgSettlementTime = useMemo(() => {
    const settlementTimes = confirmedPayments
      .filter((p) => p.settlementTime !== null && p.settlementTime !== undefined)
      .map((p) => p.settlementTime!);
    return settlementTimes.length > 0
      ? Math.round(settlementTimes.reduce((sum, t) => sum + t, 0) / settlementTimes.length)
      : 0;
  }, [confirmedPayments]);

  // Format average settlement time - show <1s for Arc
  const formatAvgSettlement = () => {
    if (!confirmedPayments.some(p => p.settlementTime != null)) return "—";
    if (avgSettlementTime < 1) return "<1s";
    if (avgSettlementTime < 60) return `${avgSettlementTime}s`;
    if (avgSettlementTime < 3600) return `${Math.round(avgSettlementTime / 60)}m`;
    return `${Math.round(avgSettlementTime / 3600)}h`;
  };

  const totalEarnedFees = Number(feeEarnings?.earningsByCurrency?.[asset]?.total ?? 0);
  // Volume per day for the last 30 days
  const volumeOverTime = useMemo(() => {
    const daily = new Map<string, number>();
    for (const payment of confirmedPayments) {
      const key = new Date(payment.createdAt).toDateString();
      daily.set(key, (daily.get(key) ?? 0) + Number(payment.amount));
    }
    return Array.from({ length: 30 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (29 - i));
      const volume = daily.get(date.toDateString()) ?? 0;
      const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { label: day, value: volume, tick: i % 7 === 1 ? day : undefined };
    });
  }, [confirmedPayments]);

  const failedCount = filteredPayments.filter((p) => p.status === "failed").length;
  const finished = confirmedPayments.length + failedCount;
  const successRate = finished ? (confirmedPayments.length / finished) * 100 : 0;

  const hasPayments = filteredPayments.length > 0;
  const unknown = isLoading ? "…" : isError ? "—" : null;

  return <Page title="Overview" actions={<CreatePaymentDialog/>} search={search} onSearch={setSearch} searchLabel="Search payments">
    <Scene className="volume" aria-label="Confirmed volume">
      <div className="volume-top">
        <p>Confirmed volume</p>
        <div className="volume-sum">{unknown ?? <Roll value={totalVolume}/>}<small>{asset}</small></div>
        <div className="coins glass" role="group" aria-label="Dashboard currency">{["USDC", "EURC", "USYC"].map(code =>
          <button type="button" key={code} aria-pressed={asset === code} onClick={() => setAsset(code)}><TokenLogo currency={code}/>{code}</button>)}</div>
      </div>
      <nav className="launch" aria-label="Collect payments">{launch.map(item => <Link key={item.href} href={item.href}><item.icon/>{item.title}</Link>)}</nav>
    </Scene>

    <Figures items={[
      { label: "Transactions", value: unknown ?? filteredPayments.length },
      { label: "Average settlement", value: unknown ?? formatAvgSettlement() },
      { label: "Average payment", value: unknown ?? (confirmedPayments.length ? <Amount value={totalVolume / confirmedPayments.length} currency={asset} logo={false}/> : "—") },
      { label: "Fees earned", value: isLoadingFees ? "…" : feesError ? "—" : <Amount value={totalEarnedFees} currency={asset} logo={false}/> },
    ]}/>

    <MerchantSetup/>

    {hasPayments && !isLoading && !debouncedSearch && <div className="pane-pair" data-lean="start">
      <Pane title={`${asset} volume`} action={<span className="text-[.9375rem] text-[var(--text-3)]">Last 30 days</span>}>
        <SleeperChart bars={volumeOverTime} format={value => money(value)} label={`${asset} volume by day, last 30 days`} height={250}/>
      </Pane>
      <Pane title="Paid or failed">
        {finished ? <div className="pass">
          <p>{successRate.toFixed(1)}<small>%</small></p>
          <Track count={40} filled={Math.round(successRate / 100 * 40)}/>
          <ul><li>Paid<b>{confirmedPayments.length}</b></li><li>Failed<b>{failedCount}</b></li></ul>
        </div> : <p className="hint">Nothing has finished yet.</p>}
      </Pane>
    </div>}

    <Pane flush title={debouncedSearch ? "Search results" : "Recent payments"} action={<Link href="/dashboard/transactions" className="pane-link">View all<ArrowUpRight/></Link>}>
      {isError ? <Failed retry={() => void refetch()}>Payments could not load.</Failed>
        : !hasPayments && !isLoading ? <Blank icon={Link2} title={`No ${asset} payments yet`} action={{ label: "Create payment link", href: "/dashboard/payment-links#new" }}>{testMode ? "Send a test payment link to see how a transaction appears here." : "Your latest payments will appear here as customers check out."}</Blank>
        : <PaymentsTable payments={debouncedSearch ? filteredPayments : filteredPayments.slice(0, 10)} loading={isLoading} search={debouncedSearch}/>}
    </Pane>
  </Page>;
}
