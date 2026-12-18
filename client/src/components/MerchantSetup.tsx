import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, FileText, ShieldCheck, Store, Wallet } from "lucide-react";
import { Link } from "wouter";
import type { Merchant, MerchantProfile } from "@shared/schema";

export function MerchantSetup() {
  const merchant = useQuery<Merchant>({ queryKey: ["/api/merchants"] });
  const linked = Boolean(merchant.data?.walletAddress);
  const profile = useQuery<MerchantProfile | null>({ queryKey: ["/api/merchant/profile"], enabled: linked });
  const activation = useQuery<{ activated: boolean }>({ queryKey: ["/api/business/activation-status"], retry: false });
  const invoices = useQuery<{ id: string }[]>({ queryKey: ["/api/invoices"], retry: false });
  const steps = [
    { icon: Wallet, title: "Receiving wallet", copy: "Verify where payments go.", href: "/dashboard/settings#wallets", query: merchant, done: linked },
    { icon: Store, title: "Business profile", copy: "Add your shop name and logo.", href: linked ? "/dashboard/settings#business" : "/dashboard/settings#wallets", query: linked ? profile : merchant, done: linked && Boolean(profile.data?.businessName) },
    { icon: ShieldCheck, title: "Activate account", copy: "Review your merchant status.", href: activation.data?.activated ? "/dashboard/settings#verification" : linked ? "/activate" : "/dashboard/settings#wallets", query: activation, done: Boolean(activation.data?.activated) },
    { icon: FileText, title: "First invoice", copy: "Bill a customer by email.", href: "/dashboard/invoices", query: invoices, done: Boolean(invoices.data?.length) },
  ];
  const completed = steps.filter(step => step.done).length;
  const next = steps.findIndex(step => !step.done);
  if (completed === steps.length) return null;
  return <section className="pay-setup">
    <div className="setup-title"><h2>Getting started</h2><span>{steps.some(step => step.query.isLoading) ? "Checking…" : completed + " of 4 complete"}</span></div>
    <div className="setup-grid">{steps.map(({icon: Icon, title, copy, href, done, query}, i) => (
      <Link key={title} href={href} data-stage={done ? "done" : i === next ? "next" : "todo"}>
        <div><Icon size={19}/>Step {i+1}<small>{query.isLoading ? "…" : query.isError ? "Check status" : done ? "Complete" : i === next ? "Up next" : "To do"}</small></div>
        <strong>{title}</strong><p>{copy}</p>
        <b>{done ? "View" : !linked && (i===1 || i===2) ? "Link wallet first" : ["Manage wallet","Edit profile","Review","Create invoice"][i]}{done ? <Check size={15}/> : <ArrowUpRight size={15}/>}</b>
      </Link>
    ))}</div>
  </section>;
}
