/**
 * Merchant Badge Claim Component
 * Allows merchants to claim their verified merchant badge (SBT)
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { getAddress, isAddress } from "viem";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, Award, ExternalLink } from "lucide-react";
import { useWallet } from "@/lib/wallet-rainbowkit";
import { apiRequest } from "@/lib/queryClient";
import { getExplorerLink } from "@/lib/arc";
import { useToast } from "@/hooks/use-toast";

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
const MERCHANT_BADGE_ADDRESS = (() => {
  if (!rawBadgeAddress || rawBadgeAddress === "0x0000000000000000000000000000000000000000") {
    return "0x0000000000000000000000000000000000000000" as `0x${string}`;
  }
  try {
    if (isAddress(rawBadgeAddress)) {
      return getAddress(rawBadgeAddress) as `0x${string}`;
    }
  } catch (e) {
    console.error("Invalid MERCHANT_BADGE_ADDRESS:", rawBadgeAddress, e);
  }
  return "0x0000000000000000000000000000000000000000" as `0x${string}`;
})();

interface BadgeStatus {
  status: "not_eligible" | "eligible" | "claimed";
  tokenId?: string;
  mintTxHash?: string;
  createdAt?: Date;
}

export function MerchantBadgeClaim() {
  const { address, isConnected, isArcChain, switchToArcChain } = useWallet();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [badgeImageLoaded, setBadgeImageLoaded] = useState(false);

  const { data: badgeStatus, isLoading: statusLoading } = useQuery<BadgeStatus>({
    queryKey: ["/api/badges/status"],
    refetchInterval: 10000, // Refetch every 10s
  });

  // Preload badge image when component mounts or when status becomes claimed
  useEffect(() => {
    if (badgeStatus?.status === "claimed" || badgeStatus?.status === "eligible") {
      const img = new Image();
      img.onload = () => setBadgeImageLoaded(true);
      img.onerror = () => setBadgeImageLoaded(false);
      img.src = "/verifiedmerchant.webp";
    }
  }, [badgeStatus?.status]);

  const { writeContract, data: hash, isPending: isMinting } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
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

  // Check if badge already exists on-chain
  const { data: hasBadgeOnChain } = useReadContract({
    address: MERCHANT_BADGE_ADDRESS,
    abi: MERCHANT_BADGE_ABI,
    functionName: "hasBadge",
    args: address ? [address] : undefined,
    query: {
      enabled: !!address && !!MERCHANT_BADGE_ADDRESS && MERCHANT_BADGE_ADDRESS !== "0x0000000000000000000000000000000000000000",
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
        title: "Badge Claimed",
        description: "Your verified merchant badge has been recorded!",
      });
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

    // Check if badge already exists on-chain
    if (hasBadgeOnChain) {
      toast({
        title: "Badge Already Claimed",
        description: "You have already claimed your Verified Merchant Badge",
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
      console.error("Mint error:", error);

      // Parse specific error messages
      let errorMessage = "Failed to mint badge";
      if (error.message?.includes("already minted")) {
        errorMessage = "Badge already minted for this address";
      } else if (error.message?.includes("gas")) {
        errorMessage = "Transaction failed - please try again";
      } else if (error.message?.includes("rejected")) {
        errorMessage = "Transaction rejected by user";
      } else if (error.message) {
        errorMessage = error.message;
      }

      toast({
        title: "Transaction Failed",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  if (statusLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (badgeStatus?.status === "claimed") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <img
              src="/verifiedmerchant.webp"
              alt="Verified Merchant Badge"
              className="w-10 h-10 object-contain"
              loading="eager"
              width={40}
              height={40}
              fetchPriority="high"
            />
            Verified Merchant Badge
          </CardTitle>
          <CardDescription>Your on-chain verification badge</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <img
              src="/verifiedmerchant.webp"
              alt="Verified Merchant Badge"
              className="w-20 h-20 object-contain"
              loading="eager"
              width={80}
              height={80}
              fetchPriority="high"
            />
            <span className="font-medium">Badge Claimed</span>
          </div>
          {badgeStatus.tokenId && (
            <div className="text-sm text-muted-foreground">
              Token ID: {badgeStatus.tokenId}
            </div>
          )}
          {badgeStatus.mintTxHash && (
            <div className="flex items-center gap-2">
              <a
                href={getExplorerLink(badgeStatus.mintTxHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline flex items-center gap-1"
              >
                View on Explorer
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (badgeStatus?.status === "eligible") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="w-5 h-5 text-primary" />
            Verified Merchant Badge
          </CardTitle>
          <CardDescription>Claim your on-chain verification badge</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            You're eligible to claim a Verified ARC Merchant Badge. This non-transferable badge proves your merchant status on-chain.
          </p>
          <Button
            onClick={handleClaimBadge}
            disabled={!isConnected || isMinting || isConfirming}
            className="w-full"
          >
            {isMinting || isConfirming ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {isMinting ? "Minting..." : "Confirming..."}
              </>
            ) : (
              <>
                <Award className="w-4 h-4 mr-2" />
                Claim Verified Merchant Badge
              </>
            )}
          </Button>
          {!isConnected && (
            <p className="text-xs text-muted-foreground text-center">
              Connect your wallet to claim
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Award className="w-5 h-5 text-muted-foreground" />
          Verified Merchant Badge
        </CardTitle>
        <CardDescription>On-chain verification badge</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2">
          <Badge variant="outline">Not Eligible</Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-2">
          Complete at least one confirmed payment to become eligible for a verified merchant badge.
        </p>
      </CardContent>
    </Card>
  );
}
