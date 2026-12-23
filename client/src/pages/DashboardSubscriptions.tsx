import { useState, type FormEvent } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ExternalLink, Pause, Play, Plus, Repeat, X } from "lucide-react";
import { MainnetWarning } from "@/components/MainnetWarning";
import { Page } from "@/components/desk/Page";
import { AmountInput } from "@/components/desk/fields";
import { Amount, Blank, CopyButton, Failed, Figures, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { isTestnetMode } from "@/config/features";
import { useAdmin } from "@/hooks/useAdmin";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface Subscription {
  id: string;
  customerEmail: string;
  customerName: string | null;
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  status: "active" | "paused" | "canceled" | "past_due";
  nextBillingAt: string;
  createdAt: string;
  customerWallet?: string | null;
  isAuthorized?: boolean;
}

const emptyForm = {
  customerEmail: "",
  customerName: "",
  amount: "",
  currency: "USDC",
  interval: "monthly" as "monthly" | "yearly",
  gracePeriodDays: 7,
  metadata: "",
  sendSubscriptionActivationEmail: false,
  sendSubscriptionChargedEmail: false,
  sendSubscriptionFailedEmail: false,
};
const emails = [
  ["sendSubscriptionActivationEmail", "When the subscription starts"],
  ["sendSubscriptionChargedEmail", "After every payment"],
  ["sendSubscriptionFailedEmail", "When a payment fails"],
] as const;

export default function DashboardSubscriptions() {
  const { toast } = useToast();
  const { premium, isPremium } = useMerchantPremium();
  const { isAdmin } = useAdmin();
  // Check if premium is active (including canceled subscriptions until expiry)
  const hasActivePremium = isPremium ||
    premium?.plan === "premium" ||
    premium?.plan === "enterprise" ||
    (premium?.status === "canceled" && premium?.expiresAt && new Date(premium.expiresAt) > new Date());
  const canSendEmails = isAdmin || hasActivePremium;
  const [createOpen, setCreateOpen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  const { data: subscriptions = [], isLoading, isError, refetch } = useQuery<Subscription[]>({
    queryKey: ["/api/subscriptions"],
    enabled: true,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/subscriptions", data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription created" });
      setCreateOpen(false);
      setFormData(emptyForm);
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create subscription", variant: "destructive" });
    },
  });

  const pauseMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/pause`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription paused" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to pause subscription", variant: "destructive" });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/resume`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription resumed" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to resume subscription", variant: "destructive" });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/cancel`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription canceled" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to cancel subscription", variant: "destructive" });
    },
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!formData.customerEmail || !formData.amount) {
      toast({ title: "Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    // Prepare payload - only include metadata if provided and valid JSON
    const payload: any = {
      customerEmail: formData.customerEmail,
      amount: formData.amount,
      currency: formData.currency,
      interval: formData.interval,
      gracePeriodDays: formData.gracePeriodDays,
    };

    if (formData.customerName) {
      payload.customerName = formData.customerName;
    }

    // Build metadata object with email flags
    let metadataObj: any = {};
    if (formData.metadata) {
      try {
        metadataObj = JSON.parse(formData.metadata);
      } catch {
        toast({ title: "Error", description: "Metadata must be valid JSON", variant: "destructive" });
        return;
      }
    }

    // Add email flags to metadata
    if (formData.sendSubscriptionActivationEmail) {
      metadataObj.sendSubscriptionActivationEmail = true;
    }
    if (formData.sendSubscriptionChargedEmail) {
      metadataObj.sendSubscriptionChargedEmail = true;
    }
    if (formData.sendSubscriptionFailedEmail) {
      metadataObj.sendSubscriptionFailedEmail = true;
    }

    if (Object.keys(metadataObj).length > 0) {
      payload.metadata = JSON.stringify(metadataObj);
    }

    createMutation.mutate(payload);
  };

  const getCheckoutLink = (subscriptionId: string) => {
    const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
    return `${baseUrl}/subscribe/${subscriptionId}`;
  };

  useNew(() => setCreateOpen(true));
  const set = (part: Partial<typeof emptyForm>) => setFormData({ ...formData, ...part });
  const every = formData.interval === "monthly" ? "month" : "year";
  const active = subscriptions.filter(sub => sub.status === "active");
  const waiting = subscriptions.filter(sub => !sub.isAuthorized && sub.status === "active").length;
  const monthly = active.filter(sub => sub.currency === "USDC").reduce((sum, sub) => sum + parseFloat(sub.amount) / (sub.interval === "yearly" ? 12 : 1), 0);

  return <Page title="Subscriptions" actions={<Button onClick={() => setCreateOpen(true)}><Plus/>Create subscription</Button>}>
    {isTestnetMode() && <MainnetWarning feature="Auto-debit subscriptions"/>}
    {subscriptions.length > 0 && <Figures items={[
      { label: "Active, per month", value: <Amount value={monthly} currency="USDC"/> },
      { label: "Active", value: active.length },
      { label: "Waiting for approval", value: waiting },
    ]}/>}

    <Pane flush>
      {isLoading ? <RowsWait/>
        : isError ? <Failed retry={() => void refetch()}>Subscriptions could not load.</Failed>
        : !subscriptions.length ? <Blank icon={Repeat} title="No subscriptions yet" action={{ label: "Create subscription", onClick: () => setCreateOpen(true) }}>Bill a customer monthly or yearly in USDC. They approve once from their wallet.</Blank>
        : <div className="rows">{subscriptions.map(sub => <article key={sub.id} className="row plan">
          <div><b>{sub.customerName || sub.customerEmail}</b><p>{sub.customerName ? sub.customerEmail : sub.customerWallet ? `${sub.customerWallet.slice(0, 6)}…${sub.customerWallet.slice(-4)}` : "No wallet yet"}</p></div>
          <div><b><Amount value={sub.amount} currency={sub.currency}/></b><p>{sub.interval === "monthly" ? "Every month" : "Every year"}, next {new Date(sub.nextBillingAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p></div>
          <div><Status value={sub.status} tone={sub.status === "past_due" ? "bad" : undefined}/>{sub.status !== "canceled" && <p>{sub.isAuthorized ? "Approved, collects automatically" : "Customer still has to approve"}</p>}</div>
          <div className="sheet-acts">
            <CopyButton text={getCheckoutLink(sub.id)} label="Copy link"/>
            <Button asChild variant="outline" size="sm"><a href={getCheckoutLink(sub.id)} target="_blank" rel="noopener noreferrer" aria-label="Open the approval page"><ExternalLink/></a></Button>
            {sub.status === "active" && <Button variant="outline" size="sm" onClick={() => pauseMutation.mutate(sub.id)} disabled={pauseMutation.isPending}><Pause/>Pause</Button>}
            {sub.status === "paused" && <Button variant="outline" size="sm" onClick={() => resumeMutation.mutate(sub.id)} disabled={resumeMutation.isPending}><Play/>Resume</Button>}
            {(sub.status === "active" || sub.status === "paused") && <Button variant="ghost" size="sm" onClick={() => cancelMutation.mutate(sub.id)} disabled={cancelMutation.isPending}><X/>Cancel</Button>}
          </div>
        </article>)}</div>}
    </Pane>

    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Create a subscription</DialogTitle><DialogDescription>Your customer approves once, then each payment collects by itself.</DialogDescription></DialogHeader>
        <form className="form" onSubmit={handleCreate}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Amount
            <AmountInput id="amount" currency={formData.currency} value={formData.amount} onChange={event => set({ amount: event.target.value })}/></label>
          <div className="tiles" role="group" aria-label="How often">{([["monthly", "Every month"], ["yearly", "Every year"]] as const).map(([value, title]) =>
            <button type="button" key={value} aria-pressed={formData.interval === value} onClick={() => set({ interval: value })}><b>{title}</b></button>)}</div>
          <label className="grid gap-2 text-[.9375rem] font-medium">Customer email
            <Input id="customer-email" type="email" value={formData.customerEmail} onChange={event => set({ customerEmail: event.target.value })} placeholder="customer@example.com"/></label>
          <details className="fold">
            <summary>More options</summary>
            <div className="form">
              <div className="form-pair">
                <label className="grid gap-2 text-[.9375rem] font-medium">Customer name (optional)
                  <Input value={formData.customerName} onChange={event => set({ customerName: event.target.value })} placeholder="Company or person"/></label>
                <label className="grid gap-2 text-[.9375rem] font-medium">Grace period in days
                  <NumberInput id="grace-period" step={1} min={0} value={formData.gracePeriodDays.toString()} onChange={event => set({ gracePeriodDays: parseInt(event.target.value) || 7 })} placeholder="7"/></label>
              </div>
              {canSendEmails && <fieldset className="grid gap-2.5"><legend>Email the customer</legend>{emails.map(([key, label]) =>
                <label key={key} className="check"><input type="checkbox" checked={formData[key]} onChange={event => set({ [key]: event.target.checked })}/><span>{label}</span></label>)}</fieldset>}
              <label className="grid gap-2 text-[.9375rem] font-medium">Metadata in JSON (optional)
                <Input id="metadata" className="font-mono" value={formData.metadata} onChange={event => set({ metadata: event.target.value })} placeholder='{"order_id": "123"}'/></label>
            </div>
          </details>
          {formData.amount && <p className="hint">{formData.amount} {formData.currency} every {every}. The first charge is created right away.</p>}
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Starting…" : `Start ${formData.interval} billing`}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </Page>;
}
