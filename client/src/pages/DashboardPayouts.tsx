import { TokenLogo } from "@/components/TokenLogo";
import { EmptyState } from "@/components/EmptyState";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Label } from "@/components/ui/label";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Plus, ArrowDownToLine, Wallet, CheckCircle, XCircle, Clock, Coins, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";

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
  const { testMode } = useTestMode();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [formData, setFormData] = useState({
    amount: "",
    currency: "USDC",
    destinationWallet: "",
  });

  const { data: payouts = [], isLoading, refetch } = useQuery<Payout[]>({
    queryKey: ["/api/payouts"],
    enabled: true,
  });

  const { data: feeEarnings, isLoading: isLoadingFees } = useQuery<FeeEarnings>({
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

  const handleCreate = () => {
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

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "failed":
        return <XCircle className="w-4 h-4 text-red-500" />;
      case "processing":
        return <Clock className="w-4 h-4 text-yellow-500" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <DashboardHeader
            title="Payouts"
            rightContent={
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="h-7 text-xs">
                    <Plus className="w-3 h-3 mr-1.5" />
                    Withdraw Funds
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Withdraw Funds</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label>Amount *</Label>
                      <NumberInput
                        step={0.01}
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="100.00"
                      />
                    </div>
                    <div>
                      <Label>Currency</Label>
                      <Input value={formData.currency} disabled />
                    </div>
                    <div>
                      <Label>Destination Wallet *</Label>
                      <Input
                        value={formData.destinationWallet}
                        onChange={(e) => setFormData({ ...formData, destinationWallet: e.target.value })}
                        placeholder="0x..."
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Funds will be sent to this wallet address
                      </p>
                    </div>
                    <Button onClick={handleCreate} disabled={createMutation.isPending} className="w-full">
                      {createMutation.isPending ? "Creating..." : "Create Payout"}
                    </Button>
                    <p className="text-xs text-muted-foreground text-center">
                      Note: You'll need to complete the transaction from your wallet
                    </p>
                  </div>
                </DialogContent>
              </Dialog>
            }
          />

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
              {/* Fee Earnings Section */}
              {feeEarnings && Object.keys(feeEarnings.earningsByCurrency).length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Coins className="w-5 h-5" />
                      Fee Earnings
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {Object.entries(feeEarnings.earningsByCurrency).map(([currency, data]) => {
                        const totalAmount = parseFloat(data.total);
                        return (
                          <div key={currency} className="flex items-center justify-between p-4 border rounded-lg">
                            <div>
                              <p className="font-medium"><TokenLogo currency={currency}/> {currency} Fees</p>
                              <p className="text-sm text-muted-foreground">
                                {data.entries.length} payment{data.entries.length !== 1 ? 's' : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <p className="text-lg font-bold">
                                  {totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} {currency}
                                </p>
                                <p className="text-xs text-muted-foreground">Available to claim</p>
                              </div>
                              <Button
                                onClick={() => handleClaimFees(currency)}
                                disabled={claimFeesMutation.isPending || totalAmount === 0}
                                size="sm"
                              >
                                {claimFeesMutation.isPending ? (
                                  <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Claiming...
                                  </>
                                ) : (
                                  <>
                                    <Wallet className="w-4 h-4 mr-2" />
                                    Claim to Wallet
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground mt-4">
                      Fees earned from payment links. Claim to add them to your treasury balance.
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Payouts Section */}
              {isLoading ? (
                <div className="text-center py-12 text-muted-foreground">Loading payouts...</div>
              ) : payouts.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={ArrowDownToLine}
                    title="No payouts yet"
                    description="Customer payments already land in your receiving address. Use payouts only to move a balance to another wallet you own."
                    action={{ label: "Withdraw funds", onClick: () => setCreateOpen(true) }}
                    secondary={{ label: "See balances", href: "/dashboard/treasury" }}
                  />
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Payouts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4">
                      {payouts.map((payout) => (
                    <Card key={payout.id}>
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base flex items-center gap-2">
                            {getStatusIcon(payout.status)}
                            <TokenLogo currency={payout.currency}/> {payout.amount} {payout.currency}
                          </CardTitle>
                          <Badge variant={payout.status === "completed" ? "default" : "secondary"}>
                            {payout.status}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-muted-foreground">Destination</p>
                            <p className="font-mono text-xs">{payout.destinationWallet}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Created</p>
                            <p className="font-medium">{new Date(payout.createdAt).toLocaleString()}</p>
                          </div>
                          {payout.txHash && (
                            <div className="md:col-span-2">
                              <p className="text-muted-foreground">Transaction Hash</p>
                              <p className="font-mono text-xs break-all">{payout.txHash}</p>
                            </div>
                          )}
                          {payout.failureReason && (
                            <div className="md:col-span-2">
                              <p className="text-muted-foreground">Failure Reason</p>
                              <p className="text-sm text-red-500">{payout.failureReason}</p>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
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

