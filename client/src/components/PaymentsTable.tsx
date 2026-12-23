import { Link, useLocation } from "wouter";
import { useEffect, useState, memo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits } from "viem";
import { ArrowUpRight, Copy, FileCheck, Link2, Loader2, MoreHorizontal, RefreshCw } from "lucide-react";
import type { Payment } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Amount, Blank, CopyButton, RowsWait, Status } from "@/components/desk/parts";
import { useToast } from "@/hooks/use-toast";
import { getExplorerLink } from "@/lib/arc";
import { apiRequest } from "@/lib/queryClient";
import { useWallet } from "@/lib/wallet-rainbowkit";

interface PaymentsTableProps {
  payments: Payment[];
  loading?: boolean;
  onRefund?: (id: string) => void;
  search?: string;
}

const formatDate = (date: Date) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Which network and currency a payment came through, when it was not plain Arc. */
function route(payment: Payment) {
  const settles = payment.settlementCurrency || "USDC";
  const parts: string[] = [];
  if (payment.conversionPath?.includes("CCTP")) parts.push("CCTP");
  if (payment.conversionPath && payment.paymentAsset && payment.paymentAsset !== `${settles}_ARC`) parts.push(`${payment.paymentAsset.split("_")[0]} → ${settles}`);
  if (payment.settlementCurrency && payment.settlementCurrency !== payment.currency) parts.push(`Settles in ${payment.settlementCurrency}`);
  return parts.join(" · ");
}

export const PaymentsTable = memo(function PaymentsTable({ payments, loading, onRefund, search = "" }: PaymentsTableProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const term = search.toLowerCase();
  const shown = payments.filter(payment =>
    payment.id.toLowerCase().includes(term) ||
    payment.description?.toLowerCase().includes(term) ||
    payment.customerEmail?.toLowerCase().includes(term));

  const copy = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    toast({ title: "Copied", description: `${label} copied to clipboard` });
  };
  const checkoutLink = (id: string) => `${window.location.origin}/checkout/${id}`;

  if (loading) return <div data-testid="payments-table"><RowsWait rows={6}/></div>;
  if (!shown.length) return <div data-testid="payments-table">{payments.length
    ? <Blank title="No payments match">Try another status filter or clear the search.</Blank>
    : <Blank icon={Link2} title="No payments yet" action={{ label: "Create payment link", href: "/dashboard/payment-links#new" }}>Share a payment link or QR code. Each payment shows up here the moment it is sent, then confirms on-chain.</Blank>}</div>;

  const routed = shown.some(route);
  return <div className="sheet" data-testid="payments-table">
    <Table>
      <TableHeader><TableRow>
        <TableHead>Customer</TableHead>
        <TableHead className="text-right">Amount</TableHead>
        <TableHead>Status</TableHead>
        {routed && <TableHead>Route</TableHead>}
        <TableHead>Transaction</TableHead>
        <TableHead>Date</TableHead>
        <TableHead><span className="sr-only">Actions</span></TableHead>
      </TableRow></TableHeader>
      <TableBody>{shown.map(payment => <TableRow key={payment.id} data-testid={`payment-row-${payment.id}`} className="cursor-pointer" onClick={() => setLocation(`/dashboard/payments/${payment.id}`)}>
        <TableCell>
          <Link href={`/dashboard/payments/${payment.id}`} onClick={event => event.stopPropagation()} className="block truncate font-medium hover:underline underline-offset-4 sm:max-w-[34ch]">{payment.customerEmail || payment.description || "No customer"}</Link>
          <span className="mono block text-sm !text-[var(--text-3)]">{payment.id.slice(0, 8)}</span>
        </TableCell>
        <TableCell data-end="true" className="text-right"><Amount value={payment.amount} currency={payment.currency}/></TableCell>
        <TableCell><Status value={payment.status}/></TableCell>
        {routed && <TableCell data-hide="true" className="text-[var(--text-2)]">{route(payment)}</TableCell>}
        <TableCell data-hide="true">{payment.txHash
          ? <a href={getExplorerLink(payment.txHash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1.5 text-sm hover:text-foreground" onClick={event => event.stopPropagation()}>{payment.txHash.slice(0, 8)}…<ArrowUpRight size={14}/></a>
          : <span className="text-[var(--text-3)]">None</span>}</TableCell>
        <TableCell data-end="true" className="whitespace-nowrap text-[var(--text-2)]">{formatDate(payment.createdAt)}</TableCell>
        <TableCell data-hide="true">
          <div className="sheet-tools" onClick={event => event.stopPropagation()}>
            <CopyButton text={checkoutLink(payment.id)} label="Copy payment link" size="icon" variant="ghost"/>
            <PaymentProofStatus payment={payment} onShare={() => copy(checkoutLink(payment.id), "Payment link")}/>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions" data-testid={`menu-${payment.id}`}><MoreHorizontal/></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setLocation(`/dashboard/payments/${payment.id}`)}><FileCheck/>View details</DropdownMenuItem>
                <DropdownMenuItem onClick={() => copy(checkoutLink(payment.id), "Payment link")}><Link2/>Copy link</DropdownMenuItem>
                <DropdownMenuItem onClick={() => copy(payment.id, "Payment ID")}><Copy/>Copy ID</DropdownMenuItem>
                {payment.txHash && <DropdownMenuItem onClick={() => window.open(getExplorerLink(payment.txHash!), "_blank")}><ArrowUpRight/>View on explorer</DropdownMenuItem>}
                {payment.status === "confirmed" && <RecordReceiptMenuItem payment={payment}/>}
                {payment.status === "confirmed" && onRefund && <DropdownMenuItem onClick={() => onRefund(payment.id)} className="text-[var(--bad)]"><RefreshCw/>Refund</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TableCell>
      </TableRow>)}</TableBody>
    </Table>
  </div>;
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

/** Receipt state for one payment: green when it is on-chain, a record button when it can be. */
function PaymentProofStatus({ payment, onShare }: { payment: Payment; onShare: () => void }) {
  const { data: proof } = useQuery<{ exists: boolean; proofTxHash?: string; eligible?: boolean }>({
    queryKey: [`/api/payments/${payment.id}/proof`],
    enabled: payment.status === "confirmed",
    refetchInterval: 30000, // Refetch every 30s
  });
  const recorded = payment.status === "confirmed" && proof?.exists && proof.proofTxHash;
  if (!recorded && payment.status === "confirmed" && proof?.eligible) return <RecordReceiptButton payment={payment}/>;
  return <Button type="button" variant="ghost" size="icon" onClick={onShare} title={recorded ? "On-chain receipt" : "Receipt"} aria-label={recorded ? "Share on-chain receipt" : "Share receipt"}>
    <FileCheck className={recorded ? "text-[var(--ok)]" : "opacity-50"}/>
  </Button>;
}

function RecordReceiptButton({ payment }: { payment: Payment }) {
  const { handleRecordProof, isLoading } = useRecordReceipt(payment);
  return <Button type="button" variant="ghost" size="icon" onClick={handleRecordProof} disabled={isLoading} title="Record on-chain receipt" aria-label="Record on-chain receipt">
    {isLoading ? <Loader2 className="animate-spin"/> : <FileCheck/>}
  </Button>;
}

function RecordReceiptMenuItem({ payment }: { payment: Payment }) {
  const { handleRecordProof, isLoading, proofStatus } = useRecordReceipt(payment);
  // Hidden once recorded, or when this payment cannot be recorded.
  if ((proofStatus?.exists && proofStatus.proofTxHash) || !proofStatus?.eligible) return null;
  return <DropdownMenuItem onClick={handleRecordProof} disabled={isLoading}>
    {isLoading ? <Loader2 className="animate-spin"/> : <FileCheck/>}{isLoading ? "Recording…" : "Record on-chain receipt"}
  </DropdownMenuItem>;
}
