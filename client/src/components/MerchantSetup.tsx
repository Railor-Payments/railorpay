import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import type { Merchant, MerchantProfile } from "@shared/schema";
import { Pane } from "@/components/desk/parts";

/** The four steps from new workspace to first paid invoice. Gone once they are done. */
export function MerchantSetup() {
  const merchant = useQuery<Merchant>({ queryKey: ["/api/merchants"] });
  const linked = Boolean(merchant.data?.walletAddress);
  const profile = useQuery<MerchantProfile | null>({ queryKey: ["/api/merchant/profile"], enabled: linked });
  const activation = useQuery<{ activated: boolean }>({ queryKey: ["/api/business/activation-status"], retry: false });
  const invoices = useQuery<{ id: string }[]>({ queryKey: ["/api/invoices"], retry: false });
  const steps = [
    { title: "Receiving wallet", copy: "Verify where payments go.", go: "Manage wallet", href: "/dashboard/settings#wallets", query: merchant, done: linked },
    { title: "Business profile", copy: "Add your shop name and logo.", go: "Edit profile", href: linked ? "/dashboard/settings#business" : "/dashboard/settings#wallets", query: linked ? profile : merchant, done: linked && Boolean(profile.data?.businessName) },
    { title: "Activate account", copy: "Review your merchant status.", go: "Review", href: activation.data?.activated ? "/dashboard/settings#verification" : linked ? "/activate" : "/dashboard/settings#wallets", query: activation, done: Boolean(activation.data?.activated) },
    { title: "First invoice", copy: "Bill a customer by email.", go: "Create invoice", href: "/dashboard/invoices#new", query: invoices, done: Boolean(invoices.data?.length) },
  ];
  const completed = steps.filter(step => step.done).length;
  const next = steps.findIndex(step => !step.done);
  const checking = steps.some(step => step.query.isLoading);
  if (completed === steps.length) return null;
  return <Pane title="Getting started" flush action={<span className="text-[.9375rem] text-[var(--text-2)]">{checking ? "Checking…" : `${completed} of 4 complete`}</span>}>
    <div className="stops">{steps.map((step, i) => {
      const label = step.query.isLoading ? "Checking…" : step.query.isError ? "Check status" : step.done ? "Done" : !linked && (i === 1 || i === 2) ? "Link wallet first" : step.go;
      return <Link key={step.title} href={step.href} data-stage={step.done ? "done" : i === next ? "next" : "todo"}><b>{step.title}</b><p>{step.copy}</p><span>{label}{!step.done && <ArrowUpRight/>}</span></Link>;
    })}</div>
  </Pane>;
}
