import { useQuery } from "@tanstack/react-query";
import { useTestMode } from "@/hooks/useTestMode";

export type ChecklistTone = "warning" | "info" | "danger";

export interface ChecklistItem {
  id: string;
  tone: ChecklistTone;
  title: string;
  detail: string;
  action: { label: string; href: string };
}

type Workspace = { walletAddress?: string | null; receivingAddress?: string | null };
type Activation = { activated: boolean; isVerified?: boolean };

/**
 * Setup steps a merchant still has to finish, derived from data the dashboard
 * already loads. Used by the header banner and the notification centre so the
 * same wording appears in both places.
 */
export function useWorkspaceChecklist() {
  const { testMode } = useTestMode();
  const { data: workspace, isLoading: loadingWorkspace } = useQuery<Workspace>({ queryKey: ["/api/merchants"] });
  const { data: activation, isLoading: loadingActivation } = useQuery<Activation>({
    queryKey: ["/api/business/activation-status"],
    retry: false,
  });

  const items: ChecklistItem[] = [];
  const hasPayoutAddress = !!(workspace?.walletAddress || workspace?.receivingAddress);

  if (workspace && !hasPayoutAddress) {
    items.push({
      id: "receiving-address",
      tone: "danger",
      title: "Add a receiving address",
      detail: "Customers cannot pay you until Railor Pay knows where to send the money.",
      action: { label: "Add address", href: "/dashboard/settings#wallets" },
    });
  }

  if (workspace && !workspace.walletAddress && workspace.receivingAddress) {
    items.push({
      id: "link-wallet",
      tone: "warning",
      title: "Link a wallet to go live",
      detail: "Test payments work now. Live payments need a one-time wallet signature to verify your business.",
      action: { label: "Link wallet", href: "/dashboard/settings#wallets" },
    });
  }

  if (activation && !activation.activated) {
    items.push({
      id: "activate-business",
      tone: "warning",
      title: "Activate your business",
      detail: "Test payments work now. Live payments open once your business profile is complete.",
      action: { label: "Activate", href: "/activate" },
    });
  }

  return {
    items,
    testMode,
    hasPayoutAddress,
    isActivated: activation?.activated,
    isLoading: loadingWorkspace || loadingActivation,
  };
}
