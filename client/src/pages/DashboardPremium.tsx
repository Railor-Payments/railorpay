import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Pause, Play } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { ExportReport, PaymentReport, ReportTools, usePaymentReport } from "@/components/desk/PaymentReport";
import { PremiumOffer, PremiumUsage, premiumPerks, usePremiumVisit } from "@/components/desk/Premium";
import { Scene } from "@/components/desk/Scene";
import { Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { apiRequest } from "@/lib/queryClient";

interface Subscription {
  id: string;
  status: "active" | "paused" | "canceled" | "past_due";
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  nextBillingAt: string;
}

const day = (value: string) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function DashboardPremium() {
  const { premium, isLoading, refetch } = useMerchantPremium();
  const queryClient = useQueryClient();
  const report = usePaymentReport();
  usePremiumVisit(!!premium?.isPremium, "analytics", "premium_analytics");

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

  if (isLoading) return <Page title="Premium"><Pane flush><RowsWait rows={6}/></Pane></Page>;
  if (!premium?.isPremium) return <Page title="Premium"><PremiumOffer title="Your brand on every payment.">Better reports, your logo on QR codes and first access to new features.</PremiumOffer></Page>;

  const ending = premium.status === "canceled";
  return <Page title="Premium" actions={<ExportReport report={report}/>}>
    <Scene art="night" at="74% 40%" className="offer" aria-label="Your Premium plan">
      <div>
        <Status value={premium.status}/>
        <h2>{premium.expiresAt ? <>{ending ? "Premium until" : "Renews"} {day(premium.expiresAt)}</> : "Premium is on"}</h2>
        <p>{ending ? "You canceled. Everything keeps working until that day." : "Everything in Premium is on for this account."}</p>
      </div>
      <ul>{premiumPerks.map(perk => <li key={perk}>{perk}</li>)}</ul>
      <dl>
        <div><dt>Plan</dt><dd className="capitalize">{premium.plan}</dd></div>
        {premium.currency && <div><dt>Paid in</dt><dd>{premium.currency}</dd></div>}
        {premium.startedAt && <div><dt>Started</dt><dd>{day(premium.startedAt)}</dd></div>}
        {premium.subscriptionId && <div><dt>Subscription</dt><dd><code>{premium.subscriptionId}</code></dd></div>}
        {premiumSubscription && <div><dt>Billing</dt><dd className="capitalize">{premiumSubscription.status.replace("_", " ")}</dd></div>}
      </dl>
      <div className="offer-acts">
        {premiumSubscription?.status === "active" && <Button variant="outline" onClick={() => pauseMutation.mutate()} disabled={pauseMutation.isPending}><Pause/>Pause</Button>}
        {premiumSubscription?.status === "paused" && <Button variant="outline" onClick={() => resumeMutation.mutate()} disabled={resumeMutation.isPending}><Play/>Resume</Button>}
        <Button variant="outline" onClick={handleContactSupport}><Mail/>Contact support</Button>
        <Button variant="ghost" onClick={handleCancel}>Cancel subscription</Button>
      </div>
    </Scene>
    <ReportTools report={report}/>
    <PaymentReport report={report} second="fees"/>
    <PremiumUsage isPremium/>
  </Page>;
}
