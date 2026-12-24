import { useState } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import type { Payment, Refund } from "@shared/schema";
import { PaymentProofRecord } from "@/components/PaymentProofRecord";
import { PageWait } from "@/components/desk/PageWait";
import { Page } from "@/components/desk/Page";
import { Amount, Blank, CopyButton, CopyLine, Facts, Pane, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProjects } from "@/hooks/useProjects";
import { apiRequest } from "@/lib/queryClient";
import { getExplorerLink } from "@/lib/arc";

const back = { href: "/dashboard/transactions", label: "All transactions" };

/** Why a payment failed, when the server stored a reason. */
function failureReason(payment: Payment): string | null {
  if (!payment.metadata || (payment.status !== "failed" && payment.status !== "expired")) return null;
  try { return JSON.parse(payment.metadata).failureReason || null; } catch { return null; }
}

export default function DashboardPaymentDetails() {
  const { nameOf } = useProjects();
  const { id } = useParams<{ id: string }>();

  const { data: payment, isLoading, refetch } = useQuery<Payment>({
    queryKey: [`/api/payments/${id}`],
    enabled: !!id,
  });

  const [refundError, setRefundError] = useState("");
  const [refundTx, setRefundTx] = useState<Record<string, string>>({});
  const { data: refunds = [], refetch: refetchRefunds } = useQuery<Array<Refund & { explorerLink?: string | null }>>({
    queryKey: [`/api/payments/${id}/refunds`],
    enabled: !!id,
  });

  const refundMutation = useMutation({
    mutationFn: async (data: { amount: string; reason?: string }) => {
      return await apiRequest("POST", `/api/payments/${id}/refund`, data);
    },
    onSuccess: () => {
      refetch();
      void refetchRefunds();
      setRefundError("");
    },
    onError: (error: Error) => setRefundError(error.message.replace(/^\d+:\s*/, "")),
  });
  const completeRefund = useMutation({
    mutationFn: async ({ refundId, txHash }: { refundId: string; txHash: string }) =>
      apiRequest("POST", `/api/refunds/${refundId}/complete`, { txHash: txHash.trim() }),
    onSuccess: () => {
      refetch();
      void refetchRefunds();
      setRefundError("");
    },
    onError: (error: Error) => setRefundError(error.message.replace(/^\d+:\s*/, "")),
  });

  if (isLoading) return <PageWait label="Loading payment"/>;
  if (!payment) return <Page title="Payment not found" back={back}><Pane flush><Blank title="This payment is not in your workspace" action={{ label: "Back to payments", href: "/dashboard/payments" }}/></Pane></Page>;

  const canRefund = payment.status === "confirmed" && !payment.isDemo;
  const reason = failureReason(payment);

  return <Page width="narrow" title={payment.description || "Payment"} back={back} actions={<CopyButton text={`${window.location.origin}/checkout/${payment.id}`} label="Copy payment link" size="default"/>}>
    <Pane>
      <div className="receipt-top">
        <p className="receipt-sum"><Amount value={payment.amount} currency={payment.currency} digits={6}/></p>
        <Status value={payment.status}/>
      </div>
      {reason && <p className="receipt-why" role="note"><b>Why it failed</b>{reason}</p>}
      <Facts items={[
        { label: "Customer", value: payment.customerEmail || "Not given" },
        { label: "Created", value: new Date(payment.createdAt).toLocaleString() },
        payment.projectId ? { label: "Project", value: nameOf(payment.projectId) ?? "Archived project" } : null,
        payment.platformFee && payment.netMerchantAmount ? { label: "Railor Pay fee", value: <Amount value={payment.platformFee} currency={payment.currency} logo={false} digits={6}/> } : null,
        payment.platformFee && payment.netMerchantAmount ? { label: "You receive", value: <b className="font-medium"><Amount value={payment.netMerchantAmount} currency={payment.currency} logo={false} digits={6}/></b> } : null,
        payment.settlementTime ? { label: "Settled in", value: `${payment.settlementTime}s` } : null,
        payment.payerWallet ? { label: "Paid from", wide: true, value: <CopyLine text={payment.payerWallet} label="Copy payer address"/> } : null,
        payment.merchantWallet ? { label: "Paid to", wide: true, value: <CopyLine text={payment.merchantWallet} label="Copy receiving address"/> } : null,
        payment.txHash ? { label: "Transaction", wide: true, value: <><CopyLine text={payment.txHash} label="Copy transaction hash" href={getExplorerLink(payment.txHash)}/><a className="pane-link mt-3" href={getExplorerLink(payment.txHash)} target="_blank" rel="noopener noreferrer">View on explorer<ArrowUpRight/></a></> } : null,
        { label: "Payment ID", wide: true, value: <CopyLine text={payment.id} label="Copy payment ID"/> },
      ]}/>
    </Pane>

    {payment.status === "confirmed" && <PaymentProofRecord payment={payment}/>}

    {canRefund && <Pane title="Refund" note="Railor Pay does not hold your funds. After you create the refund, send exactly that amount to the customer's wallet and record the transfer below. We check it on the network.">
      <form className="form" onSubmit={event => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        refundMutation.mutate({ amount: formData.get("amount") as string, reason: formData.get("reason") as string });
      }}>
        <div className="form-pair">
          <label className="field">Refund amount<input type="text" inputMode="decimal" name="amount" defaultValue={String(parseFloat(payment.amount))} required/></label>
          <label className="field">Reason (optional)<input type="text" name="reason"/></label>
        </div>
        <div><Button type="submit" variant="outline" disabled={refundMutation.isPending}>{refundMutation.isPending ? "Creating…" : "Create refund"}</Button></div>
        {refundError && <p role="alert" className="wrong">{refundError}</p>}
      </form>
    </Pane>}

    {refunds.length > 0 && <Pane title="Refunds" flush>
      <div className="rows">{refunds.map(refund => <div key={refund.id} className="row">
        <div><b><Amount value={refund.amount} currency={refund.currency} digits={6}/></b>{refund.reason && <p>{refund.reason}</p>}</div>
        <Status value={refund.status}/>
        {refund.txHash && <a className="pane-link" href={(refund.explorerLink ?? getExplorerLink(refund.txHash))} target="_blank" rel="noopener noreferrer"><code>{refund.txHash.slice(0, 10)}…{refund.txHash.slice(-6)}</code><ArrowUpRight/></a>}
        {!refund.txHash && refund.status !== "completed" && <form className="flex w-full flex-col gap-2 pt-2 sm:flex-row" onSubmit={event => {
          event.preventDefault();
          completeRefund.mutate({ refundId: refund.id, txHash: refundTx[refund.id] ?? "" });
        }}>
          <label className="sr-only" htmlFor={"refund-tx-" + refund.id}>Refund transaction hash</label>
          <Input id={"refund-tx-" + refund.id} className="font-mono" required pattern="0x[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88}" placeholder="Refund transaction hash" value={refundTx[refund.id] ?? ""} onChange={event => setRefundTx({ ...refundTx, [refund.id]: event.target.value })}/>
          <Button type="submit" variant="outline" className="min-h-11" disabled={completeRefund.isPending}>{completeRefund.isPending ? "Recording…" : "Record transfer"}</Button>
        </form>}
      </div>)}</div>
    </Pane>}
  </Page>;
}
