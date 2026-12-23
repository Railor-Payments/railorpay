import { useState, type FormEvent } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Scene } from "@/components/desk/Scene";
import { Amount, Blank, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface FeeRule {
  id: string;
  feeType: string;
  feeBasisPoints: number | null;
  feeFixedAmount: string | null;
  currency: string;
  active: boolean;
}

interface SplitRule {
  id: string;
  recipientWallet: string;
  splitBasisPoints: number;
  currency: string;
  active: boolean;
}

const emptyFee = { kind: "percent" as "percent" | "fixed", value: "", currency: "USDC" };
const emptySplit = { recipientWallet: "", percent: "", currency: "USDC" };
/** People type percent. The rules store basis points: 1% is 100. */
const toBasisPoints = (percent: string) => Math.round(parseFloat(percent) * 100);

export default function DashboardFees() {
  const { toast } = useToast();
  const [feeDialogOpen, setFeeDialogOpen] = useState(false);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [feeForm, setFeeForm] = useState(emptyFee);
  const [splitForm, setSplitForm] = useState(emptySplit);

  const { data: feeRules = [], isLoading: feesLoading, refetch: refetchFees } = useQuery<FeeRule[]>({
    queryKey: ["/api/fees/rules"],
  });

  const { data: splitRules = [], isLoading: splitsLoading, refetch: refetchSplits } = useQuery<SplitRule[]>({
    queryKey: ["/api/splits/rules"],
  });

  const createFeeMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/fees/rules", data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Fee rule created" });
      setFeeDialogOpen(false);
      setFeeForm(emptyFee);
      refetchFees();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create fee rule", variant: "destructive" });
    },
  });

  const createSplitMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/splits/rules", data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Split rule created" });
      setSplitDialogOpen(false);
      setSplitForm(emptySplit);
      refetchSplits();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create split rule", variant: "destructive" });
    },
  });

  // Merchants add processing fees only. The platform fee is set by Railor Pay and the server refuses it here.
  const handleCreateFee = (event: FormEvent) => {
    event.preventDefault();
    const percent = feeForm.kind === "percent";
    if (!(parseFloat(feeForm.value) > 0)) {
      toast({ title: "Error", description: percent ? "Enter a percentage" : "Enter an amount", variant: "destructive" });
      return;
    }
    createFeeMutation.mutate({
      feeType: "processing",
      feeBasisPoints: percent ? toBasisPoints(feeForm.value) : undefined,
      feeFixedAmount: percent ? undefined : feeForm.value,
      currency: feeForm.currency,
    });
  };

  const handleCreateSplit = (event: FormEvent) => {
    event.preventDefault();
    if (!splitForm.recipientWallet || !splitForm.percent) {
      toast({ title: "Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    createSplitMutation.mutate({
      recipientWallet: splitForm.recipientWallet,
      splitBasisPoints: toBasisPoints(splitForm.percent),
      currency: splitForm.currency,
    });
  };

  const processing = feeRules.filter(rule => rule.feeType === "processing");
  const state = (active: boolean) => <Status value={active ? "active" : "inactive"}/>;

  return <Page title="Fees and splits">
    <Scene art="switch" at="70% 50%" className="toll" aria-label="What a 100 USDC payment costs">
      <p>On a 100 USDC payment</p>
      <dl>
        <div><dt>Your customer pays</dt><dd><Amount value={100} currency="USDC" logo={false}/></dd></div>
        <div><dt>Railor Pay keeps 0.5%</dt><dd><Amount value={0.5} currency="USDC" logo={false}/></dd></div>
        <div><dt>{splitRules.length ? "Left for you and your splits" : "You receive"}</dt><dd><Amount value={99.5} currency="USDC" logo={false}/></dd></div>
      </dl>
      <p>The 0.5% is taken only from successful payments and is the same for everyone.</p>
    </Scene>

    <div className="pane-pair" data-even="true">
      <Pane title="Your processing fees" note="Extra fees you add on top." flush action={<Button variant="outline" onClick={() => setFeeDialogOpen(true)}><Plus/>Add fee</Button>}>
        {feesLoading ? <RowsWait rows={2}/> : !processing.length ? <Blank title="No extra fees"/> : <div className="rows">{processing.map(rule => <div key={rule.id} className="row">
          <div><b>{rule.feeBasisPoints ? `${rule.feeBasisPoints / 100}% of each payment` : `${rule.feeFixedAmount} ${rule.currency} per payment`}</b><p>Processing fee</p></div>{state(rule.active)}
        </div>)}</div>}
      </Pane>
      <Pane title="Splits" note="Share each payment with other wallets." flush action={<Button variant="outline" onClick={() => setSplitDialogOpen(true)}><Plus/>Add split</Button>}>
        {splitsLoading ? <RowsWait rows={2}/> : !splitRules.length ? <Blank title="No splits"/> : <div className="rows">{splitRules.map(rule => <div key={rule.id} className="row">
          <div><b>{rule.splitBasisPoints / 100}% of each payment</b><p><code>{rule.recipientWallet.slice(0, 10)}…{rule.recipientWallet.slice(-8)}</code></p></div>{state(rule.active)}
        </div>)}</div>}
      </Pane>
    </div>

    <Dialog open={feeDialogOpen} onOpenChange={setFeeDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add a processing fee</DialogTitle><DialogDescription>Charged in {feeForm.currency}, separate from the Railor Pay fee.</DialogDescription></DialogHeader>
        <form className="form" onSubmit={handleCreateFee}>
          <div className="tiles" role="group" aria-label="Kind of fee">{([["percent", "Percent", "Of each payment"], ["fixed", "Fixed amount", "The same every time"]] as const).map(([kind, title, note]) =>
            <button type="button" key={kind} aria-pressed={feeForm.kind === kind} onClick={() => setFeeForm({ ...feeForm, kind, value: "" })}><span><b>{title}</b><small>{note}</small></span></button>)}</div>
          <label className="grid gap-2 text-[.9375rem] font-medium">{feeForm.kind === "percent" ? "Percent" : `Amount in ${feeForm.currency}`}
            <NumberInput step={feeForm.kind === "percent" ? 0.1 : 0.01} min="0" value={feeForm.value} onChange={event => setFeeForm({ ...feeForm, value: event.target.value })} placeholder={feeForm.kind === "percent" ? "0.3" : "1.00"}/></label>
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setFeeDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createFeeMutation.isPending}>{createFeeMutation.isPending ? "Adding…" : "Add fee"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add a split</DialogTitle><DialogDescription>This wallet gets a share of each {splitForm.currency} payment.</DialogDescription></DialogHeader>
        <form className="form" onSubmit={handleCreateSplit}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Wallet that receives the share
            <Input className="font-mono" value={splitForm.recipientWallet} onChange={event => setSplitForm({ ...splitForm, recipientWallet: event.target.value })} placeholder="0x…" autoComplete="off"/></label>
          <label className="grid gap-2 text-[.9375rem] font-medium">Share in percent
            <NumberInput step={1} min="0" max="100" value={splitForm.percent} onChange={event => setSplitForm({ ...splitForm, percent: event.target.value })} placeholder="10"/></label>
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setSplitDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createSplitMutation.isPending}>{createSplitMutation.isPending ? "Adding…" : "Add split"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </Page>;
}
