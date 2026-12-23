/**
 * Payment Proof Record Component
 * Allows merchants to record payment proofs on-chain
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { Button } from "@/components/ui/button";
import { Pane, Status } from "@/components/desk/parts";
import { ArrowUpRight } from "lucide-react";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { apiRequest } from "@/lib/queryClient";
import { getExplorerLink } from "@/lib/arc";
import { useToast } from "@/hooks/use-toast";
import { parseUnits } from "viem";
import type { Payment } from "@shared/schema";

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

interface ProofStatus {
  exists: boolean;
  eligible: boolean;
  invoiceHash?: string;
  proofTxHash?: string;
  createdAt?: Date;
}

interface PaymentProofRecordProps {
  payment: Payment;
}

export function PaymentProofRecord({ payment }: PaymentProofRecordProps) {
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: proofStatus, isLoading: statusLoading } = useQuery<ProofStatus>({
    queryKey: [`/api/payments/${payment.id}/proof`],
    enabled: !!payment.id,
    refetchInterval: 10000,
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
    },
  });

  const { writeContract, data: hash, isPending: isRecording } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash,
  });

  // Record proof after transaction is confirmed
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
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to record proof",
        variant: "destructive",
      });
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

  const handleRecordProof = async () => {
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
    }
  };

  // Not shown while checking, or when this payment cannot be recorded.
  if (statusLoading) return null;

  if (proofStatus?.exists && proofStatus.proofTxHash) return <Pane title="On-chain receipt" note="A permanent proof of this payment is recorded on-chain." action={<Status value="confirmed" label="Recorded"/>}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {proofStatus.invoiceHash && <span className="text-[var(--text-2)]">Invoice hash <code>{proofStatus.invoiceHash.slice(0, 10)}…{proofStatus.invoiceHash.slice(-8)}</code></span>}
      <a className="pane-link" href={getExplorerLink(proofStatus.proofTxHash)} target="_blank" rel="noopener noreferrer">View on explorer<ArrowUpRight/></a>
    </div>
  </Pane>;

  if (!proofStatus?.eligible) return null;

  const busy = isRecording || isConfirming || generateHashMutation.isPending;
  return <Pane title="On-chain receipt" note={isConnected ? "Optional. Store a permanent proof of this payment on-chain." : "Optional. Connect your wallet to store a permanent proof of this payment on-chain."} action={
    <Button variant="outline" onClick={handleRecordProof} disabled={!isConnected || busy}>{generateHashMutation.isPending ? "Preparing…" : isRecording ? "Recording…" : isConfirming ? "Confirming…" : "Record receipt"}</Button>
  }/>;
}
