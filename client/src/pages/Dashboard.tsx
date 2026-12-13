import { MerchantSetup } from "@/components/MerchantSetup";
import "./merchant-workspace.css";
import { TokenLogo } from "@/components/TokenLogo";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import "./workspace.css";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { MetricCircle } from "@/components/MetricCircle";
import { PaymentsTable } from "@/components/PaymentsTable";
import { CreatePaymentDialog } from "@/components/CreatePaymentDialog";
import { TestModeToggle } from "@/components/TestModeToggle";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCode, FileText, ArrowUpRight, Link2, Code2, ChartNoAxesColumn, Search, X } from "lucide-react";
import { Link } from "wouter";
import type { Payment } from "@shared/schema";
import { useTestMode } from "@/hooks/useTestMode";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

export default function Dashboard() {
  const { testMode } = useTestMode();

  const [asset,setAsset] = useState("USDC");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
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
  // Calculate volume over time (last 30 days) for chart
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
      return {
        date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        volume,
      };
    });
  }, [confirmedPayments]);

  // Calculate success vs failed for donut chart
  const successVsFailed = useMemo(() => {
    const successCount = confirmedPayments.length;
    const failedCount = filteredPayments.filter((p) => p.status === "failed").length;
    const total = successCount + failedCount;

    // Calculate percentages
    const successPercent = total > 0 ? (successCount / total) * 100 : 0;
    const failedPercent = total > 0 ? (failedCount / total) * 100 : 0;

    return {
      data: [
        { name: "Success", value: successCount, fill: "#22C55E", percent: successPercent },
        { name: "Failed", value: failedCount, fill: "#EF4444", percent: failedPercent },
      ].filter((item) => item.value > 0),
      total,
      successPercent: successPercent.toFixed(1),
      failedPercent: failedPercent.toFixed(1),
    };
  }, [filteredPayments, confirmedPayments]);

  const hasPayments = filteredPayments.length > 0;
  const format = (amount:number) => amount.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  // Memoized event handlers to prevent recreation on every render
  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
  }, []);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearch("");
  }, []);

  const handleOpenSearch = useCallback(() => {
    setSearchOpen(true);
  }, []);

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div
        className="flex h-screen w-full relative"
        data-testid="page-dashboard"
      >
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header
            className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 border-b border-border bg-card flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <SidebarTrigger data-testid="button-sidebar-toggle" className="h-11 w-11 sm:h-8 sm:w-8 flex-shrink-0" />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-semibold leading-tight truncate"><span className="hidden lg:inline">Workspace</span></h1>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              {/* Mobile: Show search icon button, Desktop: Show full search */}
              {searchOpen ? (
                <div className="relative w-40 sm:w-48 flex items-center">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground z-10 pointer-events-none" />
                  <Input
                    placeholder="Search payments" aria-label="Search payments"
                    value={search}
                    onChange={handleSearchChange}
                    className="pl-8 pr-8 h-7 text-xs rounded-lg relative z-0"
                    data-testid="input-search-payments"
                    autoFocus
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 h-5 w-5"
                    onClick={handleCloseSearch}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <>
                  <NotificationDropdown />
                  {/* Search icon button on mobile */}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Search payments" className="h-7 w-7 md:hidden"
                    onClick={handleOpenSearch}
                  >
                    <Search className="h-4 w-4" />
                  </Button>
                  {/* Full search on desktop */}
                  <div className="hidden md:block relative w-48">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none z-10" />
                    <Input
                      placeholder="Search payments" aria-label="Search payments"
                      value={search}
                      onChange={handleSearchChange}
                      className="pl-8 h-7 text-xs rounded-lg relative z-0"
                      data-testid="input-search-payments-desktop"
                    />
                  </div>
                  <span className="network-state"><img width="18" height="18" alt="" src="/brand/arc-icon.png"/>{testMode?"Arc Testnet":"Arc Mainnet"}</span>
                  <TestModeToggle />

                </>
              )}
            </div>
          </header>
          <main className="overview">
            <div className="overview-body">
              <div className="overview-heading">
                <h1>Overview</h1>
                <CreatePaymentDialog/>
              </div>
              {!testMode && <p role="status" className="text-orange-800">Live payments use real funds.</p>}
              <section className="pay-summary" aria-label="Payment metrics">
                <div className="pay-lead">
                  <span>Confirmed volume</span>
                  <div>
                    <strong>{isLoading ? "…" : isError ? "—" : format(totalVolume)}</strong>
                    <label><TokenLogo currency={asset}/><select aria-label="Dashboard currency" value={asset} onChange={e=>setAsset(e.target.value)}><option>USDC</option><option>EURC</option><option>USYC</option></select></label>
                  </div>
                  <nav aria-label="Collect payments">
                    <Link href="/dashboard/payment-links"><Link2/>Payment links</Link>
                    <Link href="/dashboard/invoices"><FileText/>Invoices</Link>
                    <Link href="/dashboard/qr-codes"><QrCode/>QR codes</Link>
                  </nav>
                </div>
                <div className="pay-stats">
                  <div>Transactions<b>{isLoading ? "…" : isError ? "—" : filteredPayments.length}</b></div>
                  <div>Avg. settlement<b>{isLoading ? "…" : isError ? "—" : formatAvgSettlement()}</b></div>
                  <div>Avg. payment<b>{isLoading ? "…" : isError || !confirmedPayments.length ? "—" : format(totalVolume / confirmedPayments.length) + " " + asset}</b></div>
                  <div>Fees earned<b>{isLoadingFees ? "…" : feesError ? "—" : format(totalEarnedFees) + " " + asset}</b></div>
                </div>
                <nav className="pay-utilities" aria-label="Merchant tools">
                  <Link href="/developers/api-keys" aria-label="API access" title="API access"><Code2/></Link>
                  <Link href="/dashboard/reports" aria-label="Reports" title="Reports"><ChartNoAxesColumn/></Link>
                </nav>
              </section>
              <MerchantSetup/>
              {/* Charts Section */}
              {hasPayments && !isLoading && !debouncedSearch && (
                <div className="grid grid-cols-1 xl:grid-cols-[1.6fr_1fr] gap-4">
                  {/* Volume Over Time - Area Chart */}
                  <Card className="border border-white/[0.08] bg-card">
                    <CardHeader className="pb-4">
                      <CardTitle className="text-base font-semibold">{asset} volume · 30 days</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={280}>
                        <AreaChart
                          data={volumeOverTime}
                          margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
                        >
                          <defs>
                            <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ff6038" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#ff6038" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis
                            dataKey="date"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                            interval="preserveStartEnd"
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                            tickFormatter={(value) => `${value.toFixed(0)}`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "hsl(var(--popover))",
                              border: "1px solid hsl(var(--border))",
                              borderRadius: "0.5rem",
                              padding: "0.5rem",
                            }}
                            formatter={(value: number) => [
                              `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                              "Volume",
                            ]}
                          />
                          <Area isAnimationActive={false}
                            type="monotone"
                            dataKey="volume"
                            stroke="#dd4c25"
                            strokeWidth={2}
                            fill="url(#volumeGradient)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  {/* Confirmed vs failed - Circular Chart */}
                  <Card className="border border-white/[0.08] bg-card">
                    <CardHeader className="pb-4">
                      <CardTitle className="text-base font-semibold">Confirmed vs failed</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {successVsFailed.data.length > 0 ? (
                        <div className="flex flex-col items-center py-4">
                          <MetricCircle
                            value={parseFloat(successVsFailed.successPercent)}
                            max={100}
                            label="Success Rate"
                            gradient={["#22C55E", "#16A34A"]}
                            size={200}
                            strokeWidth={14}
                          />
                          {successVsFailed.failedPercent !== "0.0" && (
                            <div className="flex items-center gap-2 mt-6">
                              <div className="w-3 h-3 rounded-full bg-red-500" />
                              <span className="text-sm text-muted-foreground">
                                Failed: {successVsFailed.failedPercent}%
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
                          No payment data available
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              <div className="activity-title"><h2>{debouncedSearch?"Search results":"Recent payments"}</h2><Link href="/dashboard/transactions">View all <ArrowUpRight size={15}/></Link></div>
              {isError ? <div role="alert">Payments could not load. <button className="underline" onClick={()=>void refetch()}>Retry</button></div> : !hasPayments && !isLoading ? (
                <section className="activity-empty">
                  <div className="empty-receipt" aria-hidden="true"><img src="/brand/railor-pay-mark.svg" alt=""/><i/><i/><i/></div>
                  <h3>No {asset} payments yet</h3>
                  <p>{testMode ? "Send a test payment link to see how a transaction appears here." : "Your latest payments will appear here as customers check out."}</p>
                  <Link href="/dashboard/payment-links"><Link2 size={16}/> Create payment link</Link>
                </section>
              ) : <PaymentsTable hideHeading payments={debouncedSearch ? filteredPayments : filteredPayments.slice(0,10)} loading={isLoading} search={debouncedSearch}/>}

            </div>
          </main>
        </div>
      </div>

    </SidebarProvider>
  );
}
