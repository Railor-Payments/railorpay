/**
 * Customer Portal
 * Read-only customer portal for viewing subscriptions, invoices, and payment history
 * Wallet-based authentication
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, ArrowUpRight, X } from "lucide-react";
import { CheckoutFrame } from "@/components/CheckoutFrame";
import { Track } from "@/components/rail/Track";
import { shortAddress } from "@/lib/payment-display";
import "@/styles/portal.css";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useAccount } from "wagmi";

interface Subscription {
  id: string;
  merchantId: string;
  customerEmail: string;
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
  createdAt: string;
  description: string | null;
}

export default function CustomerPortal() {
  const { address, isConnected } = useAccount();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch customer data
  const { data: subscriptions = [], isLoading: subscriptionsLoading } = useQuery<Subscription[]>({
    queryKey: ["/api/customer/subscriptions", address],
    queryFn: async () => {
      const response = await fetch(`/api/customer/subscriptions?walletAddress=${address}`);
      if (!response.ok) throw new Error("Failed to fetch subscriptions");
      return response.json();
    },
    enabled: isConnected && !!address,
  });

  const { data: invoices = [], isLoading: invoicesLoading } = useQuery<Invoice[]>({
    queryKey: ["/api/customer/invoices", address],
    queryFn: async () => {
      const response = await fetch(`/api/customer/invoices?walletAddress=${address}`);
      if (!response.ok) throw new Error("Failed to fetch invoices");
      return response.json();
    },
    enabled: isConnected && !!address,
  });

  const { data: payments = [], isLoading: paymentsLoading } = useQuery<Payment[]>({
    queryKey: ["/api/customer/payments", address],
    queryFn: async () => {
      const response = await fetch(`/api/customer/payments?walletAddress=${address}`);
      if (!response.ok) throw new Error("Failed to fetch payments");
      return response.json();
    },
    enabled: isConnected && !!address,
  });

  const cancelSubscriptionMutation = useMutation({
    mutationFn: async (subscriptionId: string) => {
      return await apiRequest("POST", `/api/customer/subscriptions/${subscriptionId}/cancel?walletAddress=${address}`, {});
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
            <span className="portal-act">{payment.txHash ? <a href={`https://explorer.arc.network/tx/${payment.txHash}`} target="_blank" rel="noopener noreferrer"><span className="mono">{payment.txHash.slice(0, 8)}…</span><ArrowUpRight size={16}/></a> : payment.status === "pending" ? "Pending" : "None"}</span>
          </li>)}
        </Records>
      </>}
    </main>
  </div>;
}

function Records({ title, empty, count, children }: { title: string; empty: string; count: number; children: ReactNode }) {
  return <section className="portal-set"><h2>{title}</h2>{count ? <ul>{children}</ul> : <p>{empty}</p>}</section>;
}
