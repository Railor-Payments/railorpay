/**
 * Mainnet Dependency Warning Component
 * Shows warnings for features that require mainnet launch
 */

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Clock } from "lucide-react";
import { isTestnetMode } from "@/config/features";

interface MainnetWarningProps {
  feature?: string;
  className?: string;
}

export function MainnetWarning({ feature, className }: MainnetWarningProps) {
  const isTestnet = isTestnetMode();
  
  if (!isTestnet) {
    return null; // Don't show on mainnet
  }
  
  return (
    <Alert className={`border-[#efd9ae] bg-[#fdf3e1] text-[#7a4b06] ${className || ""}`}>
      <Clock className="h-4 w-4 !text-[#7a4b06]" />
      <AlertTitle className="text-sm font-semibold">
        Preview only until mainnet
      </AlertTitle>
      <AlertDescription className="text-sm text-[#7a4b06]/90">
        {feature
          ? `You can set up ${feature.toLowerCase()} now to try it. Nothing is charged until Arc mainnet launches.`
          : "You can try this now. It starts working for real when Arc mainnet launches."}
      </AlertDescription>
    </Alert>
  );
}
