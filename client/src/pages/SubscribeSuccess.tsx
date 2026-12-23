import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { CheckoutFrame } from "@/components/CheckoutFrame";
import { Track } from "@/components/rail/Track";
import { SubscriptionOrder, type SubscriptionCheckout } from "@/components/SubscriptionOrder";

export default function SubscribeSuccess() {
  const { subscriptionId } = useParams<{ subscriptionId: string }>();
  const [, setLocation] = useLocation();

  const { data: subscription, isLoading } = useQuery<SubscriptionCheckout>({
    queryKey: [`/api/subscriptions/${subscriptionId}/checkout`],
    enabled: !!subscriptionId,
  });

  if (isLoading) return <CheckoutFrame><div className="till-note" role="status"><Track count={12} run/><h1>Opening subscription</h1></div></CheckoutFrame>;
  if (!subscription) return <CheckoutFrame><div className="till-note"><h1>Subscription not found</h1><p>Check the link or ask the merchant for a new one.</p></div></CheckoutFrame>;

  return <CheckoutFrame order={<SubscriptionOrder subscription={subscription}/>} state="paid">
    <div className="till-done" role="status">
      <span className="till-tick" aria-hidden="true"><Check size={30} strokeWidth={2.25}/></span>
      <h2>Subscription successful</h2>
      <p>Your subscription is now active. Payments will be collected automatically on each billing cycle.</p>
      <Track count={56} wide state="ok" className="till-lit"/>
      <dl>
        <div><dt>Merchant</dt><dd>{subscription.merchantName}</dd></div>
        <div data-stack><dt>Subscription ID</dt><dd className="mono">{subscription.id}</dd></div>
      </dl>
      <p className="till-help">To cancel your subscription, please contact {subscription.merchantName}.</p>
      <button type="button" className="btn btn-line till-act" onClick={() => setLocation("/")}>Return to home</button>
    </div>
  </CheckoutFrame>;
}
