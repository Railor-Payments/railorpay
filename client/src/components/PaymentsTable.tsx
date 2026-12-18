import { TokenLogo } from "@/components/TokenLogo";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, ExternalLink, Copy, RefreshCw, FileCheck, ArrowLeftRight, Zap, Share2, Loader2, Link2, CreditCard } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useLocation } from "wouter";
import type { Payment } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { getExplorerLink } from "@/lib/arc";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits } from "viem";
import { useEffect, useState, memo } from "react";

interface PaymentsTableProps {
  hideHeading?: boolean;
  payments: Payment[];
  loading?: boolean;
  onRefund?: (id: string) => void;
  search?: string;
}

// Status labels mapping (theme-independent)
const statusLabels: Record<string, string> = {
  created: "Open",
  pending: "Pending",
  confirmed: "Success",
  failed: "Failed",
  refunded: "Refunded",
  expired: "Expired",
};

// Status type mapping for semantic classes
const statusTypes: Record<string, "success" | "failed" | "error" | "pending" | "muted"> = {
  created: "pending",
  pending: "pending",
  confirmed: "success",
  failed: "failed",
  expired: "muted",
  refunded: "pending",
};

export const PaymentsTable = memo(function PaymentsTable({ hideHeading, payments, loading, onRefund, search = "" }: PaymentsTableProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const filteredPayments = payments.filter((payment) =>
    payment.id.toLowerCase().includes(search.toLowerCase()) ||
    payment.description?.toLowerCase().includes(search.toLowerCase()) ||
    payment.customerEmail?.toLowerCase().includes(search.toLowerCase())
  );

  const formatAmount = (amount: string, currency: string) => {
    return `${parseFloat(amount).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied",
      description: `${label} copied to clipboard`,
    });
  };

  const copyPaymentLink = (paymentId: string) => {
    const paymentLink = `${window.location.origin}/checkout/${paymentId}`;
    copyToClipboard(paymentLink, "Payment link");
  };

  if (loading) {
    return (
      <div className="border border-border rounded-xl bg-card overflow-hidden dark:shadow-[0_2px_8px_rgba(0,0,0,0.2)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]" data-testid="payments-table">
        {!hideHeading && (<div className="px-6 py-4 border-b border-border bg-card">
          <h2 className="text-base font-semibold">Recent Payments</h2>
        </div>)}
        <div className="p-6">
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-6">
                <div className="w-32 h-4 rounded bg-muted/30 animate-pulse" />
                <div className="w-24 h-4 rounded bg-muted/30 animate-pulse ml-auto" />
                <div className="w-20 h-6 rounded-full bg-muted/30 animate-pulse" />
                <div className="w-24 h-4 rounded bg-muted/30 animate-pulse" />
                <div className="w-20 h-4 rounded bg-muted/30 animate-pulse" />
                <div className="w-24 h-4 rounded bg-muted/30 animate-pulse" />
                <div className="w-8 h-8 rounded bg-muted/30 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden dark:shadow-[0_2px_8px_rgba(0,0,0,0.2)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]" data-testid="payments-table">
      {!hideHeading && (<div className="px-6 py-4 border-b border-border bg-card">
        <h2 className="text-base font-semibold">Recent Payments</h2>
      </div>)}
      <div className="overflow-x-auto bg-card dark:bg-transparent">
        {filteredPayments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={payments.length === 0 ? "No payments yet" : "No payments match"}
            description={payments.length === 0
              ? "Share a payment link or QR code. Each payment shows up here the moment it is sent, then confirms on-chain."
              : "Try another status filter or clear the search."}
            action={payments.length === 0 ? { label: "Create payment link", href: "/dashboard/payment-links" } : undefined}
            compact
          />
        ) : (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card dark:bg-transparent">
              <TableRow className="border-b border-border hover:bg-transparent">
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider">Customer</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider text-right">Amount</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider">Status</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider">Route</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider">Settlement</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider">Date</TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider w-12"></TableHead>
                <TableHead className="h-12 font-semibold text-xs text-muted-foreground uppercase tracking-wider w-12"></TableHead>
                <TableHead className="w-12 h-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPayments.map((payment) => {
                const statusType = statusTypes[payment.status] || "pending";
                const statusLabel = statusLabels[payment.status] || "Pending";
                const statusClass = statusType === "failed" || statusType === "error" ? "status-failed" :
                  statusType === "success" ? "status-success" : "status-pending";

                return (
                  <TableRow
                    key={payment.id}
                    data-testid={`payment-row-${payment.id}`}
                    className="cursor-pointer border-b border-border/30 dark:border-white/5 group transition-colors"
                    onClick={() => setLocation(`/dashboard/payments/${payment.id}`)}
                  >
                    <TableCell className="py-4 text-sm">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {payment.customerEmail || payment.description || "No customer"}
                        </span>
                        <span className="text-xs text-muted-foreground font-mono mt-0.5">
                          {payment.id.slice(0, 8)}...
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-4 text-right">
                      <span className="font-semibold text-foreground">
                        <TokenLogo currency={payment.currency}/> {formatAmount(payment.amount, payment.currency)}
                      </span>
                    </TableCell>
                    <TableCell className="py-4">
                      {(() => {
                        // Define explicit vibrant colors for each status
                        const statusStyles: Record<string, { bg: string; text: string; border: string }> = {
                          success: { bg: '#166534', text: '#4ade80', border: 'rgba(74, 222, 128, 0.6)' },
                          pending: { bg: '#854d0e', text: '#fde047', border: 'rgba(253, 224, 71, 0.5)' },
                          failed: { bg: '#b91c1c', text: '#fca5a5', border: 'rgba(252, 165, 165, 0.6)' },
                          error: { bg: '#b91c1c', text: '#fca5a5', border: 'rgba(252, 165, 165, 0.6)' },
                          muted: { bg: '#e7e5e4', text: '#57534e', border: '#d6d3d1' },
                        };
                        const statusType = statusTypes[payment.status] || 'pending';
                        const colors = statusStyles[statusType];

                        if (payment.status === "failed") {
                          return (
                            <span
                              className="inline-flex items-center whitespace-nowrap text-[10px] h-6 px-2.5 font-medium border rounded-full cursor-pointer"
                              style={{
                                backgroundColor: colors.bg,
                                color: colors.text,
                                borderColor: colors.border,
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLocation(`/dashboard/payments/${payment.id}`);
                              }}
                            >
                              Failed · details
                            </span>
                          );
                        }

                        return (
                          <span
                            className="inline-flex items-center whitespace-nowrap text-xs h-6 px-2.5 font-medium border rounded-full"
                            style={{
                              backgroundColor: colors.bg,
                              color: colors.text,
                              borderColor: colors.border,
                            }}
                          >
                            {statusLabel}
                          </span>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="flex flex-col gap-1">
                        {payment.conversionPath && (
                          <div className="flex items-center gap-1.5">
                            {payment.conversionPath.includes("CCTP") && (
                              <Badge variant="outline" className="text-xs px-1.5 py-0 h-5">
                                <ArrowLeftRight className="w-3 h-3 mr-1" />
                                CCTP
                              </Badge>
                            )}
                            {payment.paymentAsset && payment.paymentAsset !== `${payment.settlementCurrency || 'USDC'}_ARC` && (
                              <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                                {payment.paymentAsset.split('_')[0]} → {payment.settlementCurrency || 'USDC'}
                              </span>
                            )}
                          </div>
                        )}
                        {payment.settlementCurrency && payment.settlementCurrency !== payment.currency && (
                          <Badge variant="secondary" className="text-xs w-fit">
                            Settles: {payment.settlementCurrency}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      {payment.txHash ? (
                        <a
                          href={getExplorerLink(payment.txHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline flex items-center gap-1 text-sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {payment.txHash.slice(0, 8)}...
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell className="py-4 text-sm text-muted-foreground">
                      {formatDate(payment.createdAt)}
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyPaymentLink(payment.id);
                        }}
                        title="Copy payment link"
                      >
                        <Link2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                    <TableCell className="py-4">
                      <PaymentProofStatus
                        paymentId={payment.id}
                        status={payment.status}
                        payment={payment}
                        iconOnly
                      />
                    </TableCell>
                    <TableCell className="py-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            data-testid={`menu-${payment.id}`}
                            className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              copyPaymentLink(payment.id);
                            }}
                          >
                            <Link2 className="w-4 h-4 mr-2" />
                            Copy Link
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => copyToClipboard(payment.id, "Payment ID")}
                          >
                            <Copy className="w-4 h-4 mr-2" />
                            Copy ID
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              setLocation(`/dashboard/payments/${payment.id}`);
                            }}
                          >
                            View Details
                          </DropdownMenuItem>
                          {payment.txHash && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                window.open(getExplorerLink(payment.txHash!), "_blank");
                              }}
                            >
                              <ExternalLink className="w-4 h-4 mr-2" />
                              View on Explorer
                            </DropdownMenuItem>
                          )}
                          {payment.status === "confirmed" && (
                            <RecordReceiptMenuItem payment={payment} />
                          )}
                          {payment.status === "confirmed" && onRefund && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                onRefund(payment.id);
                              }}
                              className="text-destructive"
                            >
                              <RefreshCw className="w-4 h-4 mr-2" />
                              Refund
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
});

// Invoice Payment Proof ABI
const INVOICE_PAYMENT_PROOF_ABI = [
  {
    inputs: [
      { name: "invoiceHash", type: "bytes32" },
      { name: "merchant", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "currency", type: "string" },
      { name: "paidTxHash", type: "bytes32" },
    ],
    name: "recordProof",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const;

const INVOICE_PAYMENT_PROOF_ADDRESS = (import.meta.env.VITE_INVOICE_PAYMENT_PROOF_ADDRESS || "0x0000000000000000000000000000000000000000") as `0x${string}`;

// Component to display proof status for a payment
function PaymentProofStatus({ paymentId, status, payment, iconOnly = false }: { paymentId: string; status: string; payment: Payment; iconOnly?: boolean }) {
  const { toast } = useToast();
  const { data: proofStatus } = useQuery<{ exists: boolean; proofTxHash?: string; eligible?: boolean }>({
    queryKey: [`/api/payments/${paymentId}/proof`],
    enabled: status === "confirmed",
    refetchInterval: 30000, // Refetch every 30s
  });

  const handleShare = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    const checkoutUrl = `${window.location.origin}/checkout/${payment.id}`;
    navigator.clipboard.writeText(checkoutUrl);
    toast({
      title: "Copied",
      description: "Payment link copied to clipboard",
    });
  };

  if (iconOnly) {
    if (status === "confirmed" && proofStatus?.exists && proofStatus.proofTxHash) {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleShare(e);
          }}
          className="flex items-center justify-center hover:text-primary transition-colors"
          title="On-chain receipt"
        >
          <FileCheck className="w-4 h-4 text-[#22C55E]" />
        </button>
      );
    }

    if (status === "confirmed" && proofStatus?.eligible) {
      return (
        <RecordReceiptButton payment={payment} iconOnly />
      );
    }

    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          handleShare(e);
        }}
        className="flex items-center justify-center hover:text-primary transition-colors opacity-40"
        title="Receipt"
      >
        <FileCheck className="w-4 h-4" />
      </button>
    );
  }

  if (status !== "confirmed") {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={handleShare}
          className="flex items-center gap-1 hover:text-primary transition-colors"
          title="Copy payment link"
        >
          <Share2 className="w-3 h-3" />
          <span className="text-xs text-muted-foreground hover:text-primary">Share</span>
        </button>
      </div>
    );
  }

  if (proofStatus?.exists && proofStatus.proofTxHash) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <img
            src="/verifiedmerchant.webp"
            alt="Verified On-chain Receipt"
            className="w-5 h-5 object-contain"
            loading="lazy"
            width={20}
            height={20}
          />
          <span className="text-xs text-green-500">On-chain</span>
        </div>
        <button
          onClick={handleShare}
          className="flex items-center gap-1 hover:text-primary transition-colors"
          title="Copy payment link"
        >
          <Share2 className="w-3 h-3" />
          <span className="text-xs text-muted-foreground hover:text-primary">Share</span>
        </button>
      </div>
    );
  }

  // Show clickable button if eligible to record
  if (proofStatus?.eligible) {
    return (
      <div className="flex items-center gap-2">
        <RecordReceiptButton payment={payment} />
        <button
          onClick={handleShare}
          className="flex items-center gap-1 hover:text-primary transition-colors"
          title="Copy payment link"
        >
          <Share2 className="w-3 h-3" />
          <span className="text-xs text-muted-foreground hover:text-primary">Share</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Pending</span>
      <button
        onClick={handleShare}
        className="flex items-center gap-1 hover:text-primary transition-colors"
        title="Copy payment link"
      >
        <Share2 className="w-3 h-3" />
        <span className="text-xs text-muted-foreground hover:text-primary">Share</span>
      </button>
    </div>
  );
}

// Shared hook for recording receipt
function useRecordReceipt(payment: Payment) {
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isRecording, setIsRecording] = useState(false);

  const { data: proofStatus } = useQuery<{ exists: boolean; proofTxHash?: string; eligible?: boolean }>({
    queryKey: [`/api/payments/${payment.id}/proof`],
    enabled: payment.status === "confirmed",
  });

  const generateHashMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/payments/${payment.id}/generate-invoice-hash`, {});
      return await response.json();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to generate invoice hash",
        variant: "destructive",
      });
      setIsRecording(false);
    },
  });

  const { writeContract, data: hash, isPending: isWriting } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash,
  });

  const recordProofMutation = useMutation({
    mutationFn: async (data: { invoiceHash: string; proofTxHash: string }) => {
      return await apiRequest("POST", `/api/payments/${payment.id}/record-proof`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/payments/${payment.id}/proof`] });
      queryClient.invalidateQueries({ queryKey: ["/api/payments"] });
      toast({
        title: "Proof Recorded",
        description: "Payment proof has been recorded on-chain!",
      });
      setIsRecording(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to record proof",
        variant: "destructive",
      });
      setIsRecording(false);
    },
  });

  // Handle proof transaction confirmation
  useEffect(() => {
    if (isConfirmed && hash && generateHashMutation.data?.invoiceHash) {
      recordProofMutation.mutate({
        invoiceHash: generateHashMutation.data.invoiceHash,
        proofTxHash: hash,
      });
    }
  }, [isConfirmed, hash, generateHashMutation.data]);

  const handleRecordProof = async (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }

    if (proofStatus?.exists && proofStatus.proofTxHash) {
      toast({
        title: "Already Recorded",
        description: "This payment proof has already been recorded on-chain",
      });
      return;
    }

    if (!isConnected || !address) {
      toast({
        title: "Wallet Not Connected",
        description: "Please connect your wallet first",
        variant: "destructive",
      });
      return;
    }

    if (!isArcChain) {
      try {
        await switchToArcChain();
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        toast({
          title: "Chain Switch Failed",
          description: "Please switch to ARC Testnet manually",
          variant: "destructive",
        });
        return;
      }
    }

    if (!INVOICE_PAYMENT_PROOF_ADDRESS || INVOICE_PAYMENT_PROOF_ADDRESS === "0x0000000000000000000000000000000000000000") {
      toast({
        title: "Contract Not Configured",
        description: "Invoice Payment Proof contract address is not set",
        variant: "destructive",
      });
      return;
    }

    if (!payment.txHash) {
      toast({
        title: "Payment Transaction Required",
        description: "Payment must have a transaction hash",
        variant: "destructive",
      });
      return;
    }

    if (!payment.merchantWallet) {
      toast({
        title: "Merchant Wallet Required",
        description: "Merchant wallet address is required",
        variant: "destructive",
      });
      return;
    }

    setIsRecording(true);
    try {
      // Generate invoice hash first
      const hashData = await generateHashMutation.mutateAsync();

      if (!hashData.invoiceHash) {
        throw new Error("Failed to generate invoice hash");
      }

      // Convert amount to wei (USDC uses 6 decimals)
      const amount = parseUnits(payment.amount, 6);
      const paidTxHash = payment.txHash as `0x${string}`;
      const invoiceHash = hashData.invoiceHash as `0x${string}`;
      const merchantAddress = payment.merchantWallet as `0x${string}`;

      writeContract({
        address: INVOICE_PAYMENT_PROOF_ADDRESS,
        abi: INVOICE_PAYMENT_PROOF_ABI,
        functionName: "recordProof",
        args: [
          invoiceHash,
          merchantAddress,
          amount,
          payment.currency,
          paidTxHash,
        ],
      });
    } catch (error: any) {
      toast({
        title: "Transaction Failed",
        description: error.message || "Failed to record proof",
        variant: "destructive",
      });
      setIsRecording(false);
    }
  };

  const isLoading = isRecording || isWriting || isConfirming || generateHashMutation.isPending;

  return {
    handleRecordProof,
    isLoading,
    proofStatus,
  };
}

// Component for recording receipt button in receipt column
function RecordReceiptButton({ payment, iconOnly = false }: { payment: Payment; iconOnly?: boolean }) {
  const { handleRecordProof, isLoading } = useRecordReceipt(payment);

  if (iconOnly) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          handleRecordProof(e);
        }}
        disabled={isLoading}
        className="flex items-center justify-center hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        title="Record on-chain receipt"
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <FileCheck className="w-4 h-4" />
        )}
      </button>
    );
  }

  return (
    <button
      onClick={handleRecordProof}
      disabled={isLoading}
      className="flex items-center gap-1 hover:text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      title="Record on-chain receipt"
    >
      {isLoading ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin" />
          <span className="text-xs">Recording...</span>
        </>
      ) : (
        <>
          <FileCheck className="w-3 h-3" />
          <span className="text-xs text-muted-foreground hover:text-primary">Record</span>
        </>
      )}
    </button>
  );
}

// Component for recording receipt in dropdown menu
function RecordReceiptMenuItem({ payment }: { payment: Payment }) {
  const { handleRecordProof, isLoading, proofStatus } = useRecordReceipt(payment);

  // Don't show if already recorded or not eligible
  if (proofStatus?.exists && proofStatus.proofTxHash) {
    return null;
  }

  if (!proofStatus?.eligible) {
    return null;
  }

  return (
    <DropdownMenuItem
      onClick={handleRecordProof}
      disabled={isLoading}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Recording...
        </>
      ) : (
        <>
          <FileCheck className="w-4 h-4 mr-2" />
          Record On-chain Receipt
        </>
      )}
    </DropdownMenuItem>
  );
}
