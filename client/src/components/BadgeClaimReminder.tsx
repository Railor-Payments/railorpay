/**
 * Badge Claim Reminder Modal
 * Shows a reminder to claim the Verified Merchant SBT for users who have completed onboarding
 * but haven't claimed their badge yet
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { getAddress, isAddress } from "viem";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Award, ExternalLink, CheckCircle2, Check } from "lucide-react";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { apiRequest } from "@/lib/queryClient";
import { getExplorerLink } from "@/lib/arc";
import { useToast } from "@/hooks/use-toast";

interface BadgeStatus {
  status: "not_eligible" | "eligible" | "claimed";
  tokenId?: string;
  mintTxHash?: string;
  createdAt?: Date;
}

interface BadgeClaimReminderProps {
  isOpen: boolean;
  onClose: () => void;
  onRemindLater: () => void;
  onDontShowAgain: () => void;
}

const STORAGE_KEY_REMIND_LATER = "badge_remind_later";
const STORAGE_KEY_DONT_SHOW = "badge_dont_show_again";
const REMIND_LATER_DURATION = 24 * 60 * 60 * 1000; // 24 hours

// Merchant Badge ABI (mint function)
const MERCHANT_BADGE_ABI = [
  {
    inputs: [{ name: "merchant", type: "address" }],
    name: "mint",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ name: "merchant", type: "address" }],
    name: "hasBadge",
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ name: "merchant", type: "address" }],
    name: "getBadgeTokenId",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

// Normalize the address to EIP-55 checksum format
const rawBadgeAddress = import.meta.env.VITE_MERCHANT_BADGE_ADDRESS || "";
console.log("[BadgeClaimReminder] Raw VITE_MERCHANT_BADGE_ADDRESS:", rawBadgeAddress);
console.log("[BadgeClaimReminder] Raw address length:", rawBadgeAddress.length);
console.log("[BadgeClaimReminder] Raw address type:", typeof rawBadgeAddress);

const MERCHANT_BADGE_ADDRESS = (() => {
  if (!rawBadgeAddress || rawBadgeAddress === "0x0000000000000000000000000000000000000000") {
    console.log("[BadgeClaimReminder] Address is empty or zero, returning zero address");
    return "0x0000000000000000000000000000000000000000" as `0x${string}`;
  }

  // Log isAddress result
  const isValidAddress = isAddress(rawBadgeAddress);
  console.log("[BadgeClaimReminder] isAddress() result:", isValidAddress);

  // Also try a simple regex check
  const regexCheck = /^0x[a-fA-F0-9]{40}$/.test(rawBadgeAddress);
  console.log("[BadgeClaimReminder] Regex check result:", regexCheck);

  try {
    if (isValidAddress || regexCheck) {
      const normalized = getAddress(rawBadgeAddress) as `0x${string}`;
      console.log("[BadgeClaimReminder] Normalized address:", normalized);
      return normalized;
    } else {
      console.log("[BadgeClaimReminder] Both isAddress and regex failed!");
    }
  } catch (e) {
    console.error("[BadgeClaimReminder] getAddress error:", rawBadgeAddress, e);
  }
  return "0x0000000000000000000000000000000000000000" as `0x${string}`;
})();
console.log("[BadgeClaimReminder] Final MERCHANT_BADGE_ADDRESS:", MERCHANT_BADGE_ADDRESS);

export function BadgeClaimReminder({ isOpen, onClose, onRemindLater, onDontShowAgain }: BadgeClaimReminderProps) {
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: badgeStatus, isLoading: statusLoading } = useQuery<BadgeStatus>({
    queryKey: ["/api/badges/status"],
    refetchInterval: 10000, // Refetch every 10s
    enabled: isOpen,
  });

  const { writeContract, data: hash, isPending: isMinting, error: writeError } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed, isError: isTxError } = useWaitForTransactionReceipt({
    hash,
  });

  // Query token ID after mint
  const { data: tokenId } = useReadContract({
    address: MERCHANT_BADGE_ADDRESS,
    abi: MERCHANT_BADGE_ABI,
    functionName: "getBadgeTokenId",
    args: address ? [address] : undefined,
    query: {
      enabled: isConfirmed && !!address && !!MERCHANT_BADGE_ADDRESS && MERCHANT_BADGE_ADDRESS !== "0x0000000000000000000000000000000000000000",
    },
  });

  // Record badge mint after transaction is confirmed
  const recordMintMutation = useMutation({
    mutationFn: async (data: { tokenId: string; mintTxHash: string }) => {
      return await apiRequest("POST", "/api/badges/record-mint", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/badges/status"] });
      toast({
        title: "Verification Activated",
        description: "Your merchant account is now verified on-chain.",
      });
      // Close modal after successful claim
      setTimeout(() => {
        onClose();
      }, 2000);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to record badge mint",
        variant: "destructive",
      });
    },
  });

  // Handle mint transaction confirmation
  useEffect(() => {
    if (isConfirmed && hash && tokenId !== undefined && tokenId !== null && badgeStatus?.status === "eligible") {
      recordMintMutation.mutate({
        tokenId: tokenId.toString(),
        mintTxHash: hash,
      });
    }
  }, [isConfirmed, hash, tokenId, badgeStatus]);

  // Handle transaction errors (dropped/failed transactions)
  useEffect(() => {
    if (isTxError || writeError) {
      toast({
        title: "Transaction Failed",
        description: writeError?.message || "Transaction failed or was dropped. Please try again.",
        variant: "destructive",
      });
    }
  }, [isTxError, writeError, toast]);

  const handleRemindLater = () => {
    // Store timestamp for remind later (24 hours)
    const remindLaterTime = Date.now() + REMIND_LATER_DURATION;
    localStorage.setItem(STORAGE_KEY_REMIND_LATER, remindLaterTime.toString());
    onRemindLater();
  };

  const handleDontShowAgain = () => {
    localStorage.setItem(STORAGE_KEY_DONT_SHOW, "true");
    onDontShowAgain();
  };

  const handleClaimBadge = async () => {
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

    if (!MERCHANT_BADGE_ADDRESS || MERCHANT_BADGE_ADDRESS === "0x0000000000000000000000000000000000000000") {
      toast({
        title: "Contract Not Configured",
        description: "Merchant Badge contract address is not set",
        variant: "destructive",
      });
      return;
    }

    try {
      writeContract({
        address: MERCHANT_BADGE_ADDRESS,
        abi: MERCHANT_BADGE_ABI,
        functionName: "mint",
        args: [address],
      });
    } catch (error: any) {
      toast({
        title: "Transaction Failed",
        description: error.message || "Failed to mint badge",
        variant: "destructive",
      });
    }
  };

  // Note: We now show a "verified" state instead of auto-closing when badge is claimed

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl bg-card border-border">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <img
              src="/verifiedmerchant.webp"
              alt="Verified Merchant Badge"
              className="w-12 h-12 object-contain"
              loading="eager"
              width={48}
              height={48}
              fetchPriority="high"
            />
            <div>
              <DialogTitle className="text-2xl font-bold">Verified Merchant Status</DialogTitle>
              <DialogDescription className="text-base mt-1">
                On-chain verification for your Railor Pay merchant account
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {statusLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : isConfirmed && recordMintMutation.isSuccess ? (
          <div className="space-y-6 py-4">
            <div className="flex flex-col items-center gap-4">
              <CheckCircle2 className="w-16 h-16 text-green-500" />
              <div className="text-center">
                <p className="text-lg font-semibold">Verification Activated</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your merchant account is now verified on-chain.
                </p>
              </div>
              {hash && (
                <a
                  href={getExplorerLink(hash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-primary hover:underline flex items-center gap-1"
                >
                  View transaction
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ) : badgeStatus?.status === "claimed" ? (
          <div className="space-y-6 py-4">
            <div className="flex flex-col items-center gap-4">
              <CheckCircle2 className="w-16 h-16 text-green-500" />
              <div className="text-center">
                <p className="text-lg font-semibold">Verified Merchant</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your merchant account is verified on-chain.
                </p>
              </div>
              {badgeStatus.mintTxHash && (
                <a
                  href={getExplorerLink(badgeStatus.mintTxHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-primary hover:underline flex items-center gap-1"
                >
                  View transaction
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6 py-4">
            {/* Verification Status */}
            <div className="flex flex-col items-center gap-4">
              <div className="relative">
                <img
                  src="/verifiedmerchant.webp"
                  alt="Verified Merchant Badge"
                  className="w-24 h-24 object-contain opacity-80"
                  loading="eager"
                  width={96}
                  height={96}
                  fetchPriority="high"
                />
              </div>
              <div className="text-center">
                <p className="text-lg font-semibold">Verification Available</p>
                <p className="text-sm text-muted-foreground mt-1 max-w-md">
                  This non-transferable on-chain badge verifies your merchant account and enables trusted payment interactions across Railor Pay.
                </p>
              </div>
            </div>

            {/* Primary CTA */}
            <div className="flex flex-col gap-2">
              <Button
                onClick={handleClaimBadge}
                disabled={!isConnected || isMinting || isConfirming}
                className="w-full bg-primary hover:bg-primary/90"
                size="lg"
              >
                {isMinting || isConfirming ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    {isMinting ? "Minting..." : "Confirming..."}
                  </>
                ) : isConnected ? (
                  "Mint Merchant SBT"
                ) : (
                  "Connect Wallet to Activate"
                )}
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Requires wallet signature · No transaction fees
              </p>
            </div>

            {/* Trust Signals */}
            <div className="pt-2 border-t border-border">
              <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  Non-transferable
                </span>
                <span className="flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  Wallet-bound
                </span>
                <span className="flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  On-chain verification
                </span>
              </div>
            </div>

            {/* Secondary Actions */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={handleRemindLater}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                disabled={isMinting || isConfirming}
              >
                Remind me later
              </button>
              <span className="text-xs text-muted-foreground">·</span>
              <button
                onClick={handleDontShowAgain}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                disabled={isMinting || isConfirming}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Hook to check if badge reminder should be shown
 */
export function useShouldShowBadgeReminder() {
  const { data: activationStatus } = useQuery<{ activated: boolean }>({
    queryKey: ["/api/business/activation-status"],
    retry: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const { data: badgeStatus } = useQuery<BadgeStatus>({
    queryKey: ["/api/badges/status"],
    refetchInterval: 60000,
    staleTime: 30 * 1000,
    gcTime: 2 * 60 * 1000,
  });

  // Check localStorage for dismiss preferences (only on client side)
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [remindLaterExpired, setRemindLaterExpired] = useState(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const dontShow = localStorage.getItem(STORAGE_KEY_DONT_SHOW) === "true";
      setDontShowAgain(dontShow);

      const remindLaterTime = localStorage.getItem(STORAGE_KEY_REMIND_LATER);
      const expired = remindLaterTime
        ? Date.now() > parseInt(remindLaterTime, 10)
        : true;
      setRemindLaterExpired(expired);
    }
  }, []);

  // Show reminder if:
  // 1. Business is activated (onboarding completed)
  // 2. Badge is eligible but not claimed
  // 3. User hasn't dismissed it
  const shouldShow =
    activationStatus?.activated === true &&
    badgeStatus?.status === "eligible" &&
    !dontShowAgain &&
    remindLaterExpired;

  return shouldShow;
}
