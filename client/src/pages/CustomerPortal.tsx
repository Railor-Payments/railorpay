/**
 * Customer Portal
 * Read-only customer portal for viewing subscriptions, invoices, and payment history
 * Wallet-based authentication
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, ArrowUpRight, X } from "lucide-react";
import { CheckoutFrame } from "@/components/CheckoutFrame";
import { Track } from "@/components/rail/Track";
import { shortAddress } from "@/lib/payment-display";
import "@/styles/portal.css";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useAccount, useSignMessage } from "wagmi";

interface Subscription {
  id: string;
  amount: string;
  currency: string;
  interval: string;
  status: string;
  nextBillingAt: string;
  canceledAt: string | null;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  amount: string;
  currency: string;
  status: string;
  createdAt: string;
  paymentId: string | null;
}

interface Payment {
  id: string;
  amount: string;
  currency: string;
  status: string;
  txHash: string | null;
  explorerLink: string | null;
  createdAt: string;
  description: string | null;
}

export default function CustomerPortal() {
  const { address, isConnected } = useAccount();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { signMessageAsync } = useSignMessage();
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");
  const wallet = address?.toLowerCase();
  const session = useQuery<{ address: string | null }>({ queryKey: ["/api/customer/session"], enabled: !!wallet });
  // The page only opens for the wallet that signed, not any wallet that is connected.
  const ready = !!wallet && session.data?.address === wallet;

  const { data: subscriptions = [], isLoading: subscriptionsLoading } = useQuery<Subscription[]>({ queryKey: ["/api/customer/subscriptions"], enabled: ready });
  const { data: invoices = [], isLoading: invoicesLoading } = useQuery<Invoice[]>({ queryKey: ["/api/customer/invoices"], enabled: ready });
  const { data: payments = [], isLoading: paymentsLoading } = useQuery<Payment[]>({ queryKey: ["/api/customer/payments"], enabled: ready });

  async function signIn() {
    if (!address || signing) return;
    setSigning(true);
    setError("");
    try {
      const { message } = await (await apiRequest("POST", "/api/customer/challenge", { address })).json();
      const signature = await signMessageAsync({ message });
      const signed = await (await apiRequest("POST", "/api/customer/session", { signature })).json();
      // Another wallet's records must not stay on screen.
      for (const list of ["subscriptions", "invoices", "payments"]) queryClient.removeQueries({ queryKey: ["/api/customer/" + list] });
      queryClient.setQueryData(["/api/customer/session"], signed);
    } catch (e) {
      setError(/reject|denied/i.test(e instanceof Error ? e.message : "") ? "You declined the message. Sign it to see your payments." : "Could not sign you in. Try again.");
    } finally { setSigning(false); }
  }

  const cancelSubscriptionMutation = useMutation({
    mutationFn: async (subscriptionId: string) => {
      return await apiRequest("POST", `/api/customer/subscriptions/${subscriptionId}/cancel`, {});
    },
    onSuccess: () => {
      toast({
        title: "Subscription canceled",
        description: "Your subscription has been canceled successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/customer/subscriptions"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to cancel subscription",
        variant: "destructive",
      });
    },
  });

  if (!isConnected || !address) return <CheckoutFrame><div className="till-note">
    <h1>Customer portal</h1>
    <p>Connect your wallet to view your subscriptions, invoices and payments.</p>
    <ConnectWalletButtonCustom>
      {({ openConnectModal }: { openConnectModal: () => void }) => <button type="button" className="btn till-act" onClick={openConnectModal}>Connect wallet <ArrowRight size={18}/></button>}
    </ConnectWalletButtonCustom>
  </div></CheckoutFrame>;

  if (!ready) return <CheckoutFrame><div className="till-note">
    <h1>Customer portal</h1>
    <p>Sign a message with {shortAddress(address)} to show these payments are yours. It is free and moves no money.</p>
    <button type="button" className="btn till-act" disabled={signing || session.isLoading} onClick={() => void signIn()}>{signing ? "Check your wallet…" : <>Sign in <ArrowRight size={18}/></>}</button>
    {error && <p role="alert" className="till-alert">{error}</p>}
  </div></CheckoutFrame>;

  const isLoading = subscriptionsLoading || invoicesLoading || paymentsLoading;
  const day = (value: string) => new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  const sum = (value: string, currency: string) => <b className="num">{parseFloat(value).toFixed(2)} {currency}</b>;

  return <div className="portal">
    <header className="portal-top"><Link href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay-light.svg" width="145" height="38" alt="Railor Pay"/></Link><span className="mono">{shortAddress(address)}</span>
      <h1>Your payments</h1></header>
    <main className="portal-main">
      {isLoading ? <div className="portal-load" role="status"><Track count={24} run/>Loading your payments</div> : <>
        <Records title="Subscriptions" empty="No active subscriptions" count={subscriptions.length}>
          {subscriptions.map(sub => <li key={sub.id}>
            {sum(sub.amount, sub.currency)}<span className="portal-cap">{sub.interval}</span>
            <span>{sub.nextBillingAt ? <>Next charge {day(sub.nextBillingAt)}</> : "No next charge"}</span>
            <span className="lamp" data-tone={sub.status === "active" ? "ok" : undefined}>{sub.status}</span>
            <span className="portal-act">{sub.status === "active" && !sub.canceledAt && <button type="button" onClick={() => cancelSubscriptionMutation.mutate(sub.id)} disabled={cancelSubscriptionMutation.isPending}><X size={16}/>Cancel</button>}</span>
          </li>)}
        </Records>
        <Records title="Invoices" empty="No invoices" count={invoices.length}>
          {invoices.map(invoice => <li key={invoice.id}>
            {sum(invoice.amount, invoice.currency)}<span className="mono">{invoice.invoiceNumber}</span><span>{day(invoice.createdAt)}</span>
            <span className="lamp" data-tone={invoice.status === "paid" ? "ok" : invoice.status === "failed" ? "bad" : "wait"}>{invoice.status}</span>
            <span className="portal-act"><button type="button" onClick={() => window.open(`/invoice/${invoice.id}`, "_blank")}>View<ArrowUpRight size={16}/></button></span>
          </li>)}
        </Records>
        <Records title="Payment history" empty="No payment history" count={payments.length}>
          {payments.map(payment => <li key={payment.id}>
            {sum(payment.amount, payment.currency)}<span>{payment.description || "Payment"}</span><span>{day(payment.createdAt)}</span>
            <span className="lamp" data-tone={payment.status === "confirmed" ? "ok" : payment.status === "failed" ? "bad" : "wait"}>{payment.status}</span>
            <span className="portal-act">{payment.txHash && payment.explorerLink ? <a href={payment.explorerLink} target="_blank" rel="noopener noreferrer"><span className="mono">{payment.txHash.slice(0, 8)}…</span><ArrowUpRight size={16}/></a> : payment.status === "pending" ? "Pending" : "None"}</span>
          </li>)}
        </Records>
      </>}
    </main>
  </div>;
}

function Records({ title, empty, count, children }: { title: string; empty: string; count: number; children: ReactNode }) {
  return <section className="portal-set"><h2>{title}</h2>{count ? <ul>{children}</ul> : <p>{empty}</p>}</section>;
}
