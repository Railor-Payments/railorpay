import { useEffect } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useLocation } from "wouter";
import { Crown, Calendar, Wallet, ExternalLink, Mail, Pause, Play, BarChart3, TrendingUp, DollarSign, CheckCircle2, Percent, Download } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useTestMode } from "@/hooks/useTestMode";
import type { Payment } from "@shared/schema";
import { exportPaymentsToCSV } from "@/lib/csvExport";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

interface Subscription {
  id: string;
  status: "active" | "paused" | "canceled" | "past_due";
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  nextBillingAt: string;
}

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

export default function DashboardPremium() {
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

  const { premium, isLoading, refetch } = useMerchantPremium();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { testMode } = useTestMode();
  
  // Fetch payments for analytics
  const { data: payments = [], isLoading: paymentsLoading } = useQuery<Payment[]>({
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
    enabled: !!premium?.isPremium,
    staleTime: 60 * 1000,
  });

  // Track analytics page view
  useEffect(() => {
    if (premium?.isPremium) {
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
  }, [premium?.isPremium]);

  // Fetch subscription details if subscriptionId exists
  const { data: subscriptions = [] } = useQuery<Subscription[]>({
    queryKey: ["/api/subscriptions"],
    enabled: !!premium?.subscriptionId,
  });

  const premiumSubscription = premium?.subscriptionId
    ? subscriptions.find((s) => s.id === premium.subscriptionId)
    : null;

  const pauseMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/premium/pause", {});
    },
    onSuccess: () => {
      toast({
        title: "Premium Paused",
        description: "Your premium subscription has been paused. Billing will resume when you unpause.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/premium/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions"] });
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to pause premium",
        variant: "destructive",
      });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/premium/resume", {});
    },
    onSuccess: () => {
      toast({
        title: "Premium Resumed",
        description: "Your premium subscription has been resumed.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/premium/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions"] });
      refetch();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to resume premium",
        variant: "destructive",
      });
    },
  });

  const handleCancel = async () => {
    try {
      const response = await fetch("/api/premium/cancel", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to cancel premium");
      }

      toast({
        title: "Premium Canceled",
        description: "Your premium subscription will remain active until the renewal date.",
      });

      refetch();
    } catch (error) {
      console.error("Failed to cancel premium:", error);
      toast({
        title: "Error",
        description: "Failed to cancel premium. Please contact support.",
        variant: "destructive",
      });
    }
  };

  const handleContactSupport = () => {
    const subject = encodeURIComponent("Premium Support Request");
    const body = encodeURIComponent("Hi, I need help with my Premium subscription.");
    window.location.href = `mailto:support@railor.xyz?subject=${subject}&body=${body}`;
  };

  if (isLoading) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full">
          <DashboardSidebar />
          <div className="flex-1 flex items-center justify-center">
            <div className="text-muted-foreground">Loading...</div>
          </div>
        </div>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header 
            className="flex items-center justify-between gap-4 px-6 border-b border-border/50 bg-background/95 backdrop-blur-sm flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-6 w-6" />
              <div>
                <h1 className="text-base font-semibold leading-tight">Premium</h1>
                <p className="text-[11px] text-muted-foreground mt-0.5">Manage your Premium subscription</p>
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-4xl mx-auto space-y-6">
              {premium?.isPremium ? (
                <>
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Crown className="w-5 h-5 text-primary" />
                          <CardTitle>Premium Active</CardTitle>
                        </div>
                        <Badge variant="outline" className="bg-primary/10 text-primary">
                          {premium.status}
                        </Badge>
                      </div>
                      <CardDescription>
                        {premium.status === "canceled" 
                          ? "Your subscription is canceled but remains active until the expiry date. Premium features will continue to work until then."
                          : "You're enjoying all Premium features"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-sm text-muted-foreground">Plan</div>
                          <div className="text-lg font-semibold">{premium.plan}</div>
                        </div>
                        <div>
                          <div className="text-sm text-muted-foreground">Currency</div>
                          <div className="text-lg font-semibold">{premium.currency || "N/A"}</div>
                        </div>
                        {premium.expiresAt && (
                          <div>
                            <div className="text-sm text-muted-foreground flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {premium.status === "canceled" ? "Expires On" : "Renewal Date"}
                            </div>
                            <div className="text-lg font-semibold">
                              {new Date(premium.expiresAt).toLocaleDateString()}
                            </div>
                          </div>
                        )}
                        {premium.startedAt && (
                          <div>
                            <div className="text-sm text-muted-foreground">Started</div>
                            <div className="text-lg font-semibold">
                              {new Date(premium.startedAt).toLocaleDateString()}
                            </div>
                          </div>
                        )}
                      </div>

                      {premium.subscriptionId && (
                        <div className="pt-4 border-t">
                          <div className="text-sm text-muted-foreground mb-2">Subscription ID</div>
                          <div className="font-mono text-sm">{premium.subscriptionId}</div>
                          {premiumSubscription && (
                            <div className="mt-2">
                              <Badge variant="outline" className="text-xs">
                                {premiumSubscription.status}
                              </Badge>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="pt-4 border-t space-y-2">
                        {premiumSubscription?.status === "active" ? (
                          <Button
                            variant="outline"
                            onClick={() => pauseMutation.mutate()}
                            disabled={pauseMutation.isPending}
                            className="w-full"
                          >
                            <Pause className="w-4 h-4 mr-2" />
                            Pause Subscription
                          </Button>
                        ) : premiumSubscription?.status === "paused" ? (
                          <Button
                            variant="outline"
                            onClick={() => resumeMutation.mutate()}
                            disabled={resumeMutation.isPending}
                            className="w-full"
                          >
                            <Play className="w-4 h-4 mr-2" />
                            Resume Subscription
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          onClick={handleCancel}
                          className="w-full"
                        >
                          Cancel Subscription
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={handleContactSupport}
                          className="w-full"
                        >
                          <Mail className="w-4 h-4 mr-2" />
                          Contact Support
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Premium Features</CardTitle>
                      <CardDescription>
                        Benefits included with your Premium subscription
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        <li className="flex items-start gap-2">
                          <Crown className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-sm">Premium QR branding (merchant logo in center)</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Crown className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-sm">Experimental UPI/MOA access</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Crown className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-sm">Premium analytics dashboard</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Crown className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-sm">0.5% per payment</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Crown className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-sm">Priority support</span>
                        </li>
                      </ul>
                    </CardContent>
                  </Card>

                  {/* Premium Analytics Section */}
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Crown className="w-5 h-5 text-primary" />
                          <CardTitle>Premium Analytics</CardTitle>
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
                          <Button variant="outline" size="sm" onClick={() => {
                            const filteredPayments = payments.filter((p) => 
                              p.isTest === testMode || p.isTest === undefined
                            );
                            exportPaymentsToCSV(filteredPayments);
                          }} className="h-9">
                            <Download className="w-4 h-4 mr-2" />
                            Export
                          </Button>
                        </div>
                      </div>
                      <CardDescription>
                        Payment volume and recorded platform fees
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      {/* Calculate analytics data */}
                      {(() => {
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

                        const totalVolume = confirmedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
                        const avgPaymentValue = confirmedPayments.length > 0
                          ? totalVolume / confirmedPayments.length
                          : 0;
                        const successRate = filteredPayments.length > 0
                          ? (confirmedPayments.length / filteredPayments.length) * 100
                          : 0;
                        const hasData = last30Days.some((day) => day.volume > 0 || day.count > 0);

                        return (
                          <>
                            {/* KPI Summary Row */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

                            {/* Charts */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                              <Card>
                                <CardHeader>
                                  <CardTitle className="text-base font-semibold">Volume Over Time</CardTitle>
                                </CardHeader>
                                <CardContent>
                                  {paymentsLoading ? (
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

                              <Card>
                                <CardHeader>
                                  <CardTitle className="text-base font-semibold">Recorded platform fees Over Time</CardTitle>
                                </CardHeader>
                                <CardContent>
                                  {paymentsLoading ? (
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
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                </>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Upgrade to Premium</CardTitle>
                    <CardDescription>
                      Unlock advanced reporting and merchant tools
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Premium is not currently active. Upgrade to unlock all Premium features.
                    </p>
                    <Button
                      onClick={() => setLocation("/pricing")}
                      className="w-full"
                    >
                      <Crown className="w-4 h-4 mr-2" />
                      Upgrade to Premium
                    </Button>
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
