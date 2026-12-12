import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Calendar, DollarSign, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface SubscriptionCheckout {
  id: string;
  merchantName: string;
  merchantWallet: string;
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  nextBillingAt: string;
  status: string;
  isAuthorized: boolean;
}

export default function SubscribeSuccess() {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const [, setLocation] = useLocation();

  const { data: subscription, isLoading } = useQuery<SubscriptionCheckout>({
    queryKey: [`/api/subscriptions/${subscriptionId}/checkout`],
    enabled: !!subscriptionId,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">Loading subscription details...</p>
        </div>
      </div>
    );
  }

  if (!subscription) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">Subscription not found</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const intervalText = subscription.interval === "monthly" ? "Monthly" : "Yearly";
  const nextBillingDate = new Date(subscription.nextBillingAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Check className="w-5 h-5 text-green-500" />
            Subscription Successful
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground mb-1">Subscription ID</p>
              <p className="font-mono text-xs">{subscription.id}</p>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Merchant</span>
              <span className="font-medium">{subscription.merchantName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Amount</span>
              <span className="font-semibold flex items-center gap-1">
                <DollarSign className="w-4 h-4" />
                {subscription.amount} {subscription.currency}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Billing Frequency</span>
              <Badge variant="outline">{intervalText}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Next Billing Date</span>
              <span className="text-sm font-medium flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {nextBillingDate}
              </span>
            </div>
          </div>

          <div className="rounded-md bg-muted/50 border border-border/50 p-3">
            <p className="text-sm text-foreground">
              Your subscription is now active. Payments will be collected automatically on each billing cycle.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              To cancel your subscription, please contact {subscription.merchantName}.
            </p>
          </div>

          <Button
            onClick={() => setLocation("/")}
            variant="outline"
            className="w-full"
          >
            Return to Home
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
