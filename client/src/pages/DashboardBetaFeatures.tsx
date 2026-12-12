import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { GasPriceDisplay } from "@/components/GasPriceDisplay";
import { TestModeToggle } from "@/components/TestModeToggle";
import { MoRDemo } from "@/components/MoRDemo";
import { MainnetWarning } from "@/components/MainnetWarning";
import { isTestnetMode } from "@/config/features";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Lock, Crown } from "lucide-react";
import { useEffect } from "react";
import type { Merchant } from "@shared/schema";

function PremiumUPIAccess({ merchant }: { merchant?: Merchant }) {
  useEffect(() => {
    // Track UPI access for premium users
    fetch("/api/premium/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        featureType: "upi_access",
        metadata: { page: "beta_features" },
      }),
    }).catch(() => {
      // Silently fail - usage tracking is non-blocking
    });
  }, []);

  return (
    <div id="moa">
      <MoRDemo merchant={merchant} />
    </div>
  );
}

export default function DashboardBetaFeatures() {
  const { data: merchant, isLoading } = useQuery<Merchant>({
    queryKey: ["/api/merchants"],
  });
  const { isPremium } = useMerchantPremium();
  const [, setLocation] = useLocation();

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
              <div>
                <h1 className="text-base font-semibold leading-tight">Beta Features (Demo)</h1>
                <p className="text-[11px] text-muted-foreground mt-0.5">Preview upcoming features and settlement flows</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <TestModeToggle forceDemo={true} />
              <GasPriceDisplay />
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-4xl mx-auto space-y-6">
              {isTestnetMode() && (
                <MainnetWarning feature="Experimental Beta Features" />
              )}
              {!isPremium ? (
                <Card className="border-primary/20">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Lock className="w-5 h-5 text-primary" />
                      <CardTitle>Premium Feature</CardTitle>
                    </div>
                    <CardDescription>
                      Demo Features are available for Premium subscribers.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                      <div className="flex items-start gap-2">
                        <span className="text-yellow-500 text-lg">⚠️</span>
                        <p className="text-sm text-yellow-600 dark:text-yellow-400">
                          Preview only. These features do not move funds.
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Upgrade to Premium to unlock:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                      <li>Demo Features access (preview mode)</li>
                      <li>Premium QR branding (merchant logo in center)</li>
                      <li>Premium analytics dashboard</li>
                      <li>0.5% per payment</li>
                    </ul>
                    <Button
                      onClick={() => setLocation("/pricing")}
                      className="w-full"
                    >
                      <Crown className="w-4 h-4 mr-2" />
                      Upgrade to Premium
                    </Button>
                  </CardContent>
                </Card>
              ) : !isLoading && (
                <PremiumUPIAccess merchant={merchant} />
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
