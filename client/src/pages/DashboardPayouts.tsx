import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpRight, Plus } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { Page } from "@/components/desk/Page";
import { AmountInput } from "@/components/desk/fields";
import { Amount, Blank, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { getExplorerLink } from "@/lib/arc";
import { apiRequest } from "@/lib/queryClient";

interface Payout {
  id: string;
  amount: string;
  currency: string;
  destinationWallet: string;
  status: "pending" | "processing" | "completed" | "failed";
  txHash: string | null;
  failureReason: string | null;
  createdAt: string;
}

interface FeeEarnings {
  earningsByCurrency: Record<string, { total: string; entries: any[] }>;
  totalEntries: number;
}

export default function DashboardPayouts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [formData, setFormData] = useState({
    amount: "",
    currency: "USDC",
    destinationWallet: "",
  });

  const { data: payouts = [], isLoading, isError, refetch } = useQuery<Payout[]>({
    queryKey: ["/api/payouts"],
    enabled: true,
  });

  const { data: feeEarnings } = useQuery<FeeEarnings>({
    queryKey: ["/api/payouts/fee-earnings"],
    enabled: true,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/payouts", data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Payout created. Complete the transaction from your wallet." });
      setCreateOpen(false);
      setFormData({ amount: "", currency: "USDC", destinationWallet: "" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create payout", variant: "destructive" });
    },
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!formData.amount || !formData.destinationWallet) {
      toast({ title: "Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    createMutation.mutate(formData);
  };

  const claimFeesMutation = useMutation({
    mutationFn: async (currency: string) => {
      return await apiRequest("POST", "/api/payouts/claim-fees", { currency });
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Fees claimed successfully and added to treasury balance." });
      queryClient.invalidateQueries({ queryKey: ["/api/payouts/fee-earnings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/treasury"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to claim fees", variant: "destructive" });
    },
  });

  const handleClaimFees = (currency: string) => {
    claimFeesMutation.mutate(currency);
  };

  const earned = Object.entries(feeEarnings?.earningsByCurrency ?? {});

  return <Page title="Payouts" actions={<Button onClick={() => setCreateOpen(true)}><Plus/>Withdraw funds</Button>}>
    {earned.length > 0 && <Pane title="Fees you earned" note="From payment links with your own fee. Claiming adds them to your treasury balance." flush>
      <div className="rows">{earned.map(([currency, data]) => {
        const total = parseFloat(data.total);
        return <div key={currency} className="row">
          <div className="flex items-center gap-3"><TokenLogo currency={currency} size={28}/><div><b className="text-[1.375rem] !font-normal tracking-[-.02em]"><Amount value={total} currency={currency} logo={false}/></b><p>Ready to claim</p></div></div>
          <Button variant="outline" onClick={() => handleClaimFees(currency)} disabled={claimFeesMutation.isPending || total === 0}>{claimFeesMutation.isPending ? "Claiming…" : "Claim to wallet"}</Button>
        </div>;
      })}</div>
    </Pane>}

    <Pane title={payouts.length ? "Withdrawals" : undefined} flush>
      {isLoading ? <RowsWait/>
        : isError ? <Failed retry={() => void refetch()}>Payouts could not load.</Failed>
        : !payouts.length ? <Blank icon={ArrowDownToLine} title="No payouts yet" action={{ label: "Withdraw funds", onClick: () => setCreateOpen(true) }} second={{ label: "See balances", href: "/dashboard/treasury" }}>Customer payments already land in your receiving address. Use payouts only to move a balance to another wallet you own.</Blank>
        : <div className="rows">{[...payouts].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).map(payout => <div key={payout.id} className="row">
          <div><b><Amount value={payout.amount} currency={payout.currency} digits={6}/></b><p>To <code>{payout.destinationWallet.slice(0, 10)}…{payout.destinationWallet.slice(-8)}</code></p></div>
          <Status value={payout.status}/>
          <small className="min-w-24 text-right">{new Date(payout.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small>
          {payout.txHash && <a className="pane-link" href={getExplorerLink(payout.txHash)} target="_blank" rel="noopener noreferrer">Transaction<ArrowUpRight/></a>}
          {payout.failureReason && <p className="wrong w-full">{payout.failureReason}</p>}
        </div>)}</div>}
    </Pane>

    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Withdraw funds</DialogTitle><DialogDescription>You finish the transfer from your own wallet.</DialogDescription></DialogHeader>
        <form className="form" onSubmit={handleCreate}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Amount
            <AmountInput currency={formData.currency} value={formData.amount} onChange={event => setFormData({ ...formData, amount: event.target.value })}/></label>
          <label className="grid gap-2 text-[.9375rem] font-medium">Send to this wallet
            <Input className="font-mono" value={formData.destinationWallet} onChange={event => setFormData({ ...formData, destinationWallet: event.target.value })} placeholder="0x…" autoComplete="off"/></label>
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Creating…" : "Create payout"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </Page>;
}
