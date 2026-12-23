import { Payee } from "@/components/CheckoutFrame";
import { TokenLogo } from "@/components/TokenLogo";
import { formatTokenAmount } from "@/lib/payment-display";

export interface SubscriptionCheckout {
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

/** The plan on the left of both subscription screens. */
export function SubscriptionOrder({ subscription }: { subscription: SubscriptionCheckout }) {
  const nextBillingDate = new Date(subscription.nextBillingAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return <>
    <section className="till-order">
      <Payee name={subscription.merchantName}/>
      <p className="till-label">{subscription.interval === "monthly" ? "Every month" : "Every year"}</p>
      <h1 className="num"><span>{formatTokenAmount(String(subscription.amount))}</span> <small><TokenLogo currency={subscription.currency} size={26}/>{subscription.currency}</small></h1>
    </section>
    <section className="slip" data-open="true" aria-label="Plan"><div className="slip-body"><dl>
      <div><dt>Billing</dt><dd>{subscription.interval === "monthly" ? "Monthly" : "Yearly"}</dd></div>
      <div><dt>Network</dt><dd>Arc Testnet</dd></div>
      <div><dt>Next charge</dt><dd>{nextBillingDate}</dd></div>
    </dl></div></section>
  </>;
}
