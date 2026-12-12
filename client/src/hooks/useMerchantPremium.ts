/**
 * useMerchantPremium Hook
 * Fetches and caches merchant premium status
 */

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./useAuth";

export interface PremiumStatus {
  isPremium: boolean;
  status: "inactive" | "active" | "past_due" | "canceled" | "expired";
  plan: "free" | "premium" | "enterprise";
  expiresAt: string | null;
  currency: string | null;
  startedAt: string | null;
  subscriptionId: string | null;
}

export function useMerchantPremium() {
  const { merchant } = useAuth();

  const { data, isLoading, error, refetch } = useQuery<PremiumStatus>({
    queryKey: ["/api/premium/status"],
    queryFn: async () => {
      try {
        const response = await fetch("/api/premium/status", {
          credentials: "include",
        });
        if (!response.ok) {
          // If endpoint doesn't exist or returns error, return default free status
          if (response.status === 404 || response.status >= 500) {
            return {
              isPremium: false,
              status: "inactive" as const,
              plan: "free" as const,
              expiresAt: null,
              currency: null,
              startedAt: null,
              subscriptionId: null,
            };
          }
          throw new Error("Failed to fetch premium status");
        }
        return response.json();
      } catch (error) {
        // Return default free status on error
        console.warn("Failed to fetch premium status:", error);
        return {
          isPremium: false,
          status: "inactive" as const,
          plan: "free" as const,
          expiresAt: null,
          currency: null,
          startedAt: null,
          subscriptionId: null,
        };
      }
    },
    enabled: !!merchant,
    refetchInterval: 60000, // Refetch every minute to catch expiry
    staleTime: 30000, // Consider data stale after 30 seconds
    retry: 1, // Only retry once
  });

  return {
    premium: data,
    isLoading,
    error,
    refetch,
    isPremium: data?.isPremium ?? false,
  };
}
