import { TokenLogo } from "@/components/TokenLogo";
import { DashboardHeader } from "@/components/DashboardHeader";
import { useParams } from "wouter";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, ExternalLink, RefreshCw, AlertCircle } from "lucide-react";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { getExplorerLink } from "@/lib/arc";
import type { Payment, Refund } from "@shared/schema";
import { PaymentProofRecord } from "@/components/PaymentProofRecord";

function getStatusBadge(status: string) {
  const variants: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
    created: { variant: "outline", label: "Created" },
    pending: { variant: "secondary", label: "Pending" },
    confirmed: { variant: "default", label: "Confirmed" },
    failed: { variant: "destructive", label: "Failed" },
    refunded: { variant: "outline", label: "Refunded" },
    expired: { variant: "destructive", label: "Expired" },
  };

  const config = variants[status] || { variant: "outline" as const, label: status };
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

export default function DashboardPaymentDetails() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();

  const { data: payment, isLoading, refetch } = useQuery<Payment>({
    queryKey: [`/api/payments/${id}`],
    enabled: !!id,
  });

  const [refundError, setRefundError] = useState("");
  const [refundTx, setRefundTx] = useState<Record<string, string>>({});
  const { data: refunds = [], refetch: refetchRefunds } = useQuery<Refund[]>({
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

  if (isLoading) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      </SidebarProvider>
    );
  }

  if (!payment) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full items-center justify-center">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Payment Not Found</h2>
              <Button onClick={() => setLocation("/dashboard/payments")} variant="outline">
                Back to Payments
              </Button>
            </CardContent>
          </Card>
        </div>
      </SidebarProvider>
    );
  }

  const canRefund = payment.status === "confirmed" && !payment.isDemo;

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <DashboardHeader title="Payment details" subtitle={`Payment ID: ${payment.id}`} showSearch={false} rightContent={
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setLocation("/dashboard/transactions")}>
              <ArrowLeft className="w-3 h-3 mr-1.5" />
              All transactions
            </Button>
          } />

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-4xl mx-auto space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Payment</CardTitle>
                    {getStatusBadge(payment.status)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Amount</p>
                      <p className="text-lg font-semibold">
                        {parseFloat(payment.amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}{" "}
                        <TokenLogo currency={payment.currency}/> {payment.currency}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Customer</p>
                      <p className="text-lg truncate">{payment.customerEmail || "Not given"}</p>
                      {(payment.status === "failed" || payment.status === "expired") && (() => {
                        let failureReason = null;
                        try {
                          if (payment.metadata) {
                            const metadata = JSON.parse(payment.metadata);
                            failureReason = metadata.failureReason || null;
                          }
                        } catch {
                          // Invalid JSON, ignore
                        }
                        return failureReason ? (
                          <div className="mt-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                            <p className="text-sm font-medium text-destructive mb-1">Failure Reason</p>
                            <p className="text-sm text-destructive/90">{failureReason}</p>
                          </div>
                        ) : null;
                      })()}
                    </div>
                    {payment.platformFee && payment.netMerchantAmount && (
                      <div className="col-span-2 grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-3">
                        <div>
                          <p className="text-sm text-muted-foreground">Railor Pay fee</p>
                          <p className="text-sm">{parseFloat(payment.platformFee).toLocaleString("en-US", { minimumFractionDigits: 2 })} {payment.currency}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">You receive</p>
                          <p className="text-sm font-semibold">{parseFloat(payment.netMerchantAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })} {payment.currency}</p>
                        </div>
                      </div>
                    )}
                    {payment.payerWallet && (
                      <div>
                        <p className="text-sm text-muted-foreground">Paid from</p>
                        <p className="text-sm font-mono break-all">{payment.payerWallet}</p>
                      </div>
                    )}
                    {payment.merchantWallet && (
                      <div>
                        <p className="text-sm text-muted-foreground">Paid to</p>
                        <p className="text-sm font-mono break-all">{payment.merchantWallet}</p>
                      </div>
                    )}
                    {payment.txHash && (
                      <div className="col-span-2">
                        <p className="text-sm text-muted-foreground mb-2">Transaction</p>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-mono break-all">{payment.txHash}</p>
                          <a
                            href={getExplorerLink(payment.txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    )}
                    {payment.description && (
                      <div className="col-span-2">
                        <p className="text-sm text-muted-foreground">Description</p>
                        <p className="text-sm">{payment.description}</p>
                      </div>
                    )}
                    <div>
                      <p className="text-sm text-muted-foreground">Created</p>
                      <p className="text-sm">
                        {new Date(payment.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {payment.settlementTime && (
                      <div>
                        <p className="text-sm text-muted-foreground">Settled in</p>
                        <p className="text-sm">{payment.settlementTime}s</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {payment.status === "confirmed" && (
                <PaymentProofRecord payment={payment} />
              )}

              {canRefund && (
                <Card>
                  <CardHeader>
                    <CardTitle>Refund</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const formData = new FormData(e.currentTarget);
                        refundMutation.mutate({
                          amount: formData.get("amount") as string,
                          reason: formData.get("reason") as string,
                        });
                      }}
                      className="space-y-4"
                    >
                      <div>
                        <label className="text-sm font-medium">Refund Amount</label>
                        <input
                          type="text"
                          name="amount"
                          defaultValue={String(parseFloat(payment.amount))}
                          className="w-full mt-1 px-3 py-2 border rounded-md"
                          required
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Reason (optional)</label>
                        <textarea
                          name="reason"
                          className="w-full mt-1 px-3 py-2 border rounded-md"
                          rows={3}
                        />
                      </div>
                      <Button type="submit" disabled={refundMutation.isPending}>
                        {refundMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          "Create Refund"
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">Railor Pay does not hold your funds. After you create the refund, send the amount from your wallet and record the transfer below.</p>
                      {refundError && <p role="alert" className="text-sm text-destructive">{refundError}</p>}
                    </form>
                  </CardContent>
                </Card>
              )}

              {refunds.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Refunds</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {refunds.map((refund) => (
                        <div key={refund.id} className="border rounded-lg p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-semibold">
                              {parseFloat(refund.amount).toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                              })}{" "}
                              {refund.currency}
                            </span>
                            <Badge>{refund.status}</Badge>
                          </div>
                          {refund.txHash && (
                            <div className="flex items-center gap-2 mt-2">
                              <span className="text-sm text-muted-foreground">Tx:</span>
                              <span className="text-sm font-mono">{refund.txHash}</span>
                              <a
                                href={getExplorerLink(refund.txHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                          )}
                          {refund.reason && (
                            <p className="text-sm text-muted-foreground mt-2">{refund.reason}</p>
                          )}
                          {!refund.txHash && refund.status !== "completed" && (
                            <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={e => {
                              e.preventDefault();
                              completeRefund.mutate({ refundId: refund.id, txHash: refundTx[refund.id] ?? "" });
                            }}>
                              <label className="sr-only" htmlFor={"refund-tx-" + refund.id}>Refund transaction hash</label>
                              <input id={"refund-tx-" + refund.id} required pattern="0x[a-fA-F0-9]{64}" placeholder="Refund transaction hash (0x…)"
                                value={refundTx[refund.id] ?? ""} onChange={e => setRefundTx({ ...refundTx, [refund.id]: e.target.value })}
                                className="flex-1 rounded-md border px-3 py-2 font-mono text-sm" />
                              <Button type="submit" variant="outline" disabled={completeRefund.isPending}>
                                {completeRefund.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Record transfer"}
                              </Button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

