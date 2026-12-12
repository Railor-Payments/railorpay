/**
 * Customer Portal
 * Read-only customer portal for viewing subscriptions, invoices, and payment history
 * Wallet-based authentication
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, FileText, CreditCard, Repeat, ExternalLink, X } from "lucide-react";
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
  const [, setLocation] = useLocation();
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

  if (!isConnected || !address) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Customer Portal</CardTitle>
            <CardDescription>Connect your wallet to view your subscriptions and invoices</CardDescription>
          </CardHeader>
          <CardContent>
            <ConnectWalletButtonCustom>
              {() => null}
            </ConnectWalletButtonCustom>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isLoading = subscriptionsLoading || invoicesLoading || paymentsLoading;

  return (
    <div className="min-h-screen bg-background p-4 lg:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Customer Portal</h1>
            <p className="text-muted-foreground mt-2">View your subscriptions, invoices, and payment history</p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <>
            {/* Subscriptions */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Repeat className="w-5 h-5" />
                  Active Subscriptions
                </CardTitle>
              </CardHeader>
              <CardContent>
                {subscriptions.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No active subscriptions</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Amount</TableHead>
                        <TableHead>Interval</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Next Billing</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subscriptions.map((sub) => (
                        <TableRow key={sub.id}>
                          <TableCell className="font-medium">
                            {parseFloat(sub.amount).toFixed(2)} {sub.currency}
                          </TableCell>
                          <TableCell className="capitalize">{sub.interval}</TableCell>
                          <TableCell>
                            <Badge variant={sub.status === "active" ? "default" : "secondary"}>
                              {sub.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {sub.nextBillingAt
                              ? new Date(sub.nextBillingAt).toLocaleDateString()
                              : "N/A"}
                          </TableCell>
                          <TableCell>
                            {sub.status === "active" && !sub.canceledAt && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => cancelSubscriptionMutation.mutate(sub.id)}
                                disabled={cancelSubscriptionMutation.isPending}
                              >
                                <X className="w-4 h-4 mr-2" />
                                Cancel
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Invoices */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Invoices
                </CardTitle>
              </CardHeader>
              <CardContent>
                {invoices.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No invoices</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice Number</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoices.map((invoice) => (
                        <TableRow key={invoice.id}>
                          <TableCell className="font-mono text-sm">{invoice.invoiceNumber}</TableCell>
                          <TableCell className="font-medium">
                            {parseFloat(invoice.amount).toFixed(2)} {invoice.currency}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                invoice.status === "paid"
                                  ? "default"
                                  : invoice.status === "failed"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {invoice.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{new Date(invoice.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => window.open(`/invoice/${invoice.id}`, "_blank")}
                            >
                              <ExternalLink className="w-4 h-4 mr-2" />
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Payment History */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5" />
                  Payment History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {payments.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No payment history</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Transaction</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell className="font-medium">
                            {parseFloat(payment.amount).toFixed(2)} {payment.currency}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                payment.status === "confirmed"
                                  ? "default"
                                  : payment.status === "failed"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {payment.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{new Date(payment.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell>
                            {payment.txHash ? (
                              <a
                                href={`https://explorer.arc.network/tx/${payment.txHash}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline font-mono text-xs"
                              >
                                {payment.txHash.slice(0, 10)}...
                              </a>
                            ) : (
                              <span className="text-muted-foreground">Pending</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
