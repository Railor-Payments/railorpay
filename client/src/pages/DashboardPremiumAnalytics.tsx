import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { TestModeToggle } from "@/components/TestModeToggle";
import { StatusIndicator } from "@/components/StatusIndicator";
import { GasPriceDisplay } from "@/components/GasPriceDisplay";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, TrendingUp, DollarSign, CheckCircle2, BarChart3, Crown, Percent } from "lucide-react";
import { useTestMode } from "@/hooks/useTestMode";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import type { Payment } from "@shared/schema";
import { exportPaymentsToCSV } from "@/lib/csvExport";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Dot,
  BarChart,
  Bar,
} from "recharts";

// Custom tooltip component for financial charts
const FinancialTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const dataKey = payload[0].dataKey;
    const value = payload[0].value;
    
    let formattedValue: string;
    if (dataKey === "volume" || dataKey === "platformFees") {
      formattedValue = `$${value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    } else {
      formattedValue = value.toLocaleString("en-US");
    }
    
    return (
      <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg">
        <p className="text-sm font-medium text-foreground">
          {formattedValue}
        </p>
      </div>
    );
  }
  return null;
};

// Active dot for hover
const ActiveDot = (props: any) => {
  return (
    <Dot
      {...props}
      r={4}
      fill="hsl(var(--primary))"
      stroke="hsl(var(--background))"
      strokeWidth={2}
    />
  );
};

export default function DashboardPremiumAnalytics() {
  // Intercept and suppress Node.removeChild errors from recharts/animations
  useEffect(() => {
    const errorHandler = (event: ErrorEvent) => {
      const errorMsg = event.message?.toLowerCase() || '';
      if (errorMsg.includes('node.removechild') || errorMsg.includes('the node to be removed is not a child')) {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
    };

    const rejectionHandler = (event: PromiseRejectionEvent) => {
      const reason = String(event.reason || '').toLowerCase();
      if (reason.includes('node.removechild') || reason.includes('the node to be removed is not a child')) {
        event.preventDefault();
        return false;
      }
    };

    window.addEventListener('error', errorHandler, true);
    window.addEventListener('unhandledrejection', rejectionHandler, true);

    return () => {
      window.removeEventListener('error', errorHandler, true);
      window.removeEventListener('unhandledrejection', rejectionHandler, true);
    };
  }, []);

  const { testMode } = useTestMode();
  const { isPremium } = useMerchantPremium();
  const [, setLocation] = useLocation();
  const { data: payments = [], isLoading } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  // Fetch premium usage stats
  const { data: usageStats } = useQuery<{
    totalUsage: number;
    byFeature: Record<string, number>;
  }>({
    queryKey: ["/api/premium/usage"],
    enabled: isPremium,
    staleTime: 60 * 1000,
  });

  // Track analytics page view
  useEffect(() => {
    if (isPremium) {
      fetch("/api/premium/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          featureType: "analytics",
          metadata: { page: "premium_analytics" },
        }),
      }).catch(() => {
        // Silently fail - usage tracking is non-blocking
      });
    }
  }, [isPremium]);

  // Redirect if not premium
  if (!isPremium) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full">
          <DashboardSidebar />
          <div className="flex-1 flex items-center justify-center">
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Premium Feature</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Premium Analytics is available for Premium subscribers.
                </p>
                <Button onClick={() => setLocation("/pricing")} className="w-full">
                  <Crown className="w-4 h-4 mr-2" />
                  Upgrade to Premium
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </SidebarProvider>
    );
  }

  // Filter by test mode
  const filteredPayments = payments.filter((p) => 
    p.isTest === testMode || p.isTest === undefined
  );

  const confirmedPayments = filteredPayments.filter((p) => p.status === "confirmed");

  // Calculate volume over time (last 30 days)
  const last30Days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - i));
    const dateStr = date.toISOString().split("T")[0];
    
    const dayPayments = confirmedPayments.filter((p) => {
      const paymentDate = new Date(p.createdAt).toISOString().split("T")[0];
      return paymentDate === dateStr;
    });
    
    const volume = dayPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

    const platformFees = dayPayments.reduce((sum, p) => sum + Number(p.platformFee ?? 0), 0);
    
    return {
      date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      volume,
      count: dayPayments.length,
      platformFees,
    };
  });

  const totalPlatformFees = confirmedPayments.reduce((sum, p) => sum + Number(p.platformFee ?? 0), 0);

  // Total volume
  const totalVolume = confirmedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

  // Calculate average payment value
  const avgPaymentValue = confirmedPayments.length > 0
    ? totalVolume / confirmedPayments.length
    : 0;

  // Success rate
  const successRate = filteredPayments.length > 0
    ? (confirmedPayments.length / filteredPayments.length) * 100
    : 0;

  // Check if there's meaningful data to display
  const hasData = last30Days.some((day) => day.volume > 0 || day.count > 0);

  const handleExportCSV = () => {
    exportPaymentsToCSV(filteredPayments);
  };

  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header 
            className="flex items-center justify-between gap-4 px-6 border-b border-border/50 bg-background/95 backdrop-blur-sm flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-6 w-6" />
            </div>
            <div className="flex items-center gap-2">
              <GasPriceDisplay />
              <StatusIndicator />
              <TestModeToggle />
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
              {/* Page Header */}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Crown className="w-5 h-5 text-primary" />
                    <h1 className="text-2xl font-semibold tracking-tight">Premium Analytics</h1>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">
                    Payment volume and recorded platform fees
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Select defaultValue="last-30-days">
                    <SelectTrigger className="w-[180px] h-9">
                      <SelectValue placeholder="Select date range" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="last-7-days">Last 7 days</SelectItem>
                      <SelectItem value="last-30-days">Last 30 days</SelectItem>
                      <SelectItem value="last-90-days">Last 90 days</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={handleExportCSV} className="h-9">
                    <Download className="w-4 h-4 mr-2" />
                    Export Report
                  </Button>
                </div>
              </div>

              {/* KPI Summary Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Total Volume Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Total Volume
                    </CardTitle>
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      ${totalVolume.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Recorded platform fees Card (Premium Perk) */}
                <Card className="border-primary/20 bg-primary/5">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Recorded platform fees
                    </CardTitle>
                    <Percent className="h-4 w-4 text-primary" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-primary">
                      ${totalPlatformFees.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Recorded on completed payments
                    </p>
                  </CardContent>
                </Card>

                {/* Success Rate Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Success Rate
                    </CardTitle>
                    <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {successRate.toFixed(1)}%
                    </div>
                  </CardContent>
                </Card>

                {/* Average Payment Value Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Avg Payment Value
                    </CardTitle>
                    <TrendingUp className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      ${avgPaymentValue.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Main Chart Section - 2 Column Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Volume Over Time Chart */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Volume Over Time</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {isLoading ? (
                      <div className="flex items-center justify-center h-[300px]">
                        <div className="text-sm text-muted-foreground">Loading...</div>
                      </div>
                    ) : !hasData ? (
                      <div className="flex flex-col items-center justify-center h-[300px] text-center">
                        <BarChart3 className="h-12 w-12 text-muted-foreground/30 mb-4" />
                        <p className="text-sm text-muted-foreground">
                          Data will appear once payments are processed
                        </p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart
                          data={last30Days}
                          margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="hsl(var(--border))"
                            vertical={false}
                            opacity={0.3}
                          />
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
                            tickFormatter={(value) =>
                              value.toLocaleString("en-US", {
                                notation: "compact",
                                compactDisplay: "short",
                              })
                            }
                          />
                          <Tooltip content={<FinancialTooltip />} />
                          <Line
                            type="monotone"
                            dataKey="volume"
                            stroke="hsl(var(--primary))"
                            strokeWidth={2}
                            dot={false}
                            activeDot={<ActiveDot />}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                {/* Recorded platform fees Over Time Chart */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Recorded platform fees Over Time</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {isLoading ? (
                      <div className="flex items-center justify-center h-[300px]">
                        <div className="text-sm text-muted-foreground">Loading...</div>
                      </div>
                    ) : !hasData ? (
                      <div className="flex flex-col items-center justify-center h-[300px] text-center">
                        <Percent className="h-12 w-12 text-muted-foreground/30 mb-4" />
                        <p className="text-sm text-muted-foreground">
                          Data will appear once payments are processed
                        </p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart
                          data={last30Days}
                          margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="hsl(var(--border))"
                            vertical={false}
                            opacity={0.3}
                          />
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
                            tickFormatter={(value) =>
                              `$${value.toLocaleString("en-US", {
                                notation: "compact",
                                compactDisplay: "short",
                              })}`
                            }
                          />
                          <Tooltip content={<FinancialTooltip />} />
                          <Bar
                            dataKey="platformFees"
                            fill="hsl(var(--primary))"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Premium Usage Stats */}
              {usageStats && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Premium Feature Usage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <div className="text-sm text-muted-foreground">Total Usage</div>
                        <div className="text-2xl font-bold">{usageStats.totalUsage}</div>
                      </div>
                      {Object.entries(usageStats.byFeature).map(([feature, count]) => (
                        <div key={feature}>
                          <div className="text-sm text-muted-foreground capitalize">
                            {feature.replace("_", " ")}
                          </div>
                          <div className="text-2xl font-bold">{count as number}</div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
