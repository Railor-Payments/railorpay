import { useState, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowRight, Check, Wallet } from "lucide-react";
import { CheckoutFrame } from "@/components/CheckoutFrame";
import { SubscriptionOrder, type SubscriptionCheckout as Subscription } from "@/components/SubscriptionOrder";
import { Track } from "@/components/rail/Track";
import { apiRequest } from "@/lib/queryClient";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useSignMessage } from "wagmi";
import { useToast } from "@/hooks/use-toast";

export default function SubscribeCheckout() {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const [authorizationState, setAuthorizationState] = useState<"idle" | "signing" | "authorizing" | "success" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const { data: subscription, isLoading, error: fetchError } = useQuery<Subscription>({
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

  if (isLoading) return <CheckoutFrame><div className="till-note" role="status"><Track count={12} run/><h1>Opening subscription</h1></div></CheckoutFrame>;

  if (fetchError || !subscription) return <CheckoutFrame><div className="till-note" role="alert">
    <h1>{fetchError ? "Couldn’t load this subscription" : "Subscription not found"}</h1>
    <p>Check the link or ask the merchant for a new one.</p>
  </div></CheckoutFrame>;

  const order = <SubscriptionOrder subscription={subscription}/>;

  if (subscription.isAuthorized) return <CheckoutFrame order={order} state="paid"><div className="till-done">
    <span className="till-tick" aria-hidden="true"><Check size={30} strokeWidth={2.25}/></span>
    <h2>Already authorized</h2>
    <p>This subscription has already been authorized. Payments will be collected automatically.</p>
    <button type="button" className="btn till-act" onClick={() => setLocation(`/subscribe/${subscriptionId}/success`)}>View subscription details <ArrowRight size={18}/></button>
  </div></CheckoutFrame>;

  const busy = authorizationState === "signing" || authorizationState === "authorizing" || isSigning;
  return <CheckoutFrame order={order} state={authorizationState === "success" ? "paid" : "wait"}>
    <section className="till-form" aria-labelledby="subscribe-title">
      <div className="till-note">
        <h2 id="subscribe-title">Subscribe to {subscription.merchantName}</h2>
        <p>You will be charged automatically every billing cycle. This authorization allows recurring payments.</p>
      </div>
      {!isConnected ? <>
        <p className="till-help">Connect your wallet to authorize this subscription.</p>
        <div className="till-go"><ConnectWalletButtonCustom>
          {({ openConnectModal }: { openConnectModal: () => void }) => <button type="button" className="btn till-act" onClick={openConnectModal}>Connect wallet <ArrowRight size={18}/></button>}
        </ConnectWalletButtonCustom></div>
      </> : <>
        <div className="till-token"><Wallet size={20} aria-hidden/><b>Connected</b><span className="mono">{address?.slice(0, 6)}…{address?.slice(-4)}</span></div>
        {error && <p className="till-alert" role="alert">{error}</p>}
        <div className="till-go"><button type="button" className="btn till-act" onClick={handleAuthorize} disabled={busy} data-busy={busy}>
          {authorizationState === "signing" || isSigning ? <><Track count={9} run/>Signing…</>
            : authorizationState === "authorizing" ? <><Track count={9} run/>Authorizing…</>
            : <>Subscribe & authorize <ArrowRight size={18}/></>}
        </button></div>
      </>}
    </section>
  </CheckoutFrame>;
}
