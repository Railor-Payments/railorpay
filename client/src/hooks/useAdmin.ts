/**
 * useAdmin Hook
 * Checks if the current user is an admin
 */

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  walletAddress?: string | null;
}

export function useAdmin() {
  const { data, isLoading, error } = useQuery<AdminUser>({
    queryKey: ["/api/admin/me"],
    queryFn: async () => {
      try {
        const response = await apiRequest("GET", "/api/admin/me");
        if (!response.ok) {
          // If not authenticated as admin, return null
          if (response.status === 401 || response.status === 403) {
            return null;
          }
          throw new Error("Failed to fetch admin status");
        }
        return await response.json();
      } catch (error) {
        // Return null if not admin (not an error state)
        return null;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000, // Consider data stale after 5 minutes
  });

  return {
    admin: data || null,
    isLoading,
    isAdmin: !!data,
    error: error && data === undefined ? error : null,
  };
}
