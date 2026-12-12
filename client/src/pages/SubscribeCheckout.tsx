import { useState, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Check, Wallet, Calendar, DollarSign, AlertCircle, Shield } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useSignMessage } from "wagmi";
import { useToast } from "@/hooks/use-toast";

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

export default function SubscribeCheckout() {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const [authorizationState, setAuthorizationState] = useState<"idle" | "signing" | "authorizing" | "success" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const { data: subscription, isLoading, error: fetchError } = useQuery<SubscriptionCheckout>({
    queryKey: [`/api/subscriptions/${subscriptionId}/checkout`],
    enabled: !!subscriptionId,
  });

  const { signMessageAsync, isPending: isSigning } = useSignMessage();

  // Generate authorization message
  const authorizationMessage = useMemo(() => {
    if (!subscription || !address) return "";
    return `I authorize ${subscription.merchantName} to charge my wallet ${address} ${subscription.amount} ${subscription.currency} every ${subscription.interval} for subscription ${subscription.id}.\n\nThis authorization allows automatic recurring payments.`;
  }, [subscription, address]);

  const authorizeMutation = useMutation({
    mutationFn: async ({ signature, message }: { signature: string; message: string }) => {
      return await apiRequest("POST", `/api/subscriptions/${subscriptionId}/authorize`, {
        customerWallet: address,
        signature,
        message,
      });
    },
    onSuccess: () => {
      setAuthorizationState("success");
      toast({
        title: "Subscription authorized",
        description: "Your subscription is now active. Payments will be collected automatically.",
      });
      // Redirect to success page after a short delay
      setTimeout(() => {
        setLocation(`/subscribe/${subscriptionId}/success`);
      }, 2000);
    },
    onError: (error: any) => {
      setAuthorizationState("error");
      setError(error.message || "Failed to authorize subscription");
      toast({
        title: "Authorization failed",
        description: error.message || "Failed to authorize subscription",
        variant: "destructive",
      });
    },
  });

  const handleAuthorize = async () => {
    if (!isConnected || !address) {
      setError("Please connect your wallet first");
      return;
    }

    if (!isArcChain) {
      try {
        await switchToArcChain();
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        setError("Failed to switch to ARC Testnet");
        return;
      }
    }

    if (!subscription || !authorizationMessage) {
      setError("Subscription details not loaded");
      return;
    }

    try {
      setAuthorizationState("signing");
      setError(null);

      // Sign the authorization message
      const signature = await signMessageAsync({ message: authorizationMessage });
      
      setAuthorizationState("authorizing");
      
      // Send authorization to backend
      await authorizeMutation.mutateAsync({
        signature,
        message: authorizationMessage,
      });
    } catch (error: any) {
      setAuthorizationState("error");
      if (error.message?.includes("reject") || error.message?.includes("denied")) {
        setError("Signature request was rejected");
      } else {
        setError(error.message || "Failed to sign authorization");
      }
    }
  };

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

  if (fetchError || !subscription) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                {fetchError ? "Failed to load subscription" : "Subscription not found"}
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (subscription.isAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Check className="w-5 h-5 text-green-500" />
              Already Authorized
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This subscription has already been authorized. Payments will be collected automatically.
            </p>
            <Button
              onClick={() => setLocation(`/subscribe/${subscriptionId}/success`)}
              className="w-full"
            >
              View Subscription Details
            </Button>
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
          <CardTitle>Subscribe to {subscription.merchantName}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Subscription Details */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Amount</span>
              <span className="font-semibold flex items-center gap-1">
                <DollarSign className="w-4 h-4" />
                {subscription.amount} {subscription.currency}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Billing Interval</span>
              <Badge variant="outline">{intervalText}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Next Billing Date</span>
              <span className="text-sm font-medium flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {nextBillingDate}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Network</span>
              <Badge>ARC Testnet</Badge>
            </div>
          </div>

          <Alert>
            <Shield className="h-4 w-4" />
            <AlertDescription>
              You will be charged automatically every billing cycle. This authorization allows recurring payments.
            </AlertDescription>
          </Alert>

          {/* Wallet Connection */}
          {!isConnected ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Connect your wallet to authorize this subscription</p>
              <ConnectWalletButtonCustom>
                {() => null}
              </ConnectWalletButtonCustom>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm">
                <Wallet className="w-4 h-4 text-green-500" />
                <span className="text-muted-foreground">Connected:</span>
                <span className="font-mono text-xs">{address?.slice(0, 6)}...{address?.slice(-4)}</span>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                onClick={handleAuthorize}
                disabled={authorizationState === "signing" || authorizationState === "authorizing" || isSigning}
                className="w-full"
                size="lg"
              >
                {authorizationState === "signing" || isSigning ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Signing...
                  </>
                ) : authorizationState === "authorizing" ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Authorizing...
                  </>
                ) : (
                  <>
                    <Shield className="w-4 h-4 mr-2" />
                    Subscribe & Authorize
                  </>
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
