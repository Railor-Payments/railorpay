/**
 * Mainnet Dependency Warning Component
 * Shows warnings for features that require mainnet launch
 */

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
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
    <Alert className={`border-blue-500/20 bg-blue-500/10 ${className || ""}`}>
      <AlertCircle className="h-4 w-4 text-blue-600" />
      <AlertTitle className="text-sm font-semibold text-blue-600">
        Active on mainnet launch
      </AlertTitle>
      <AlertDescription className="text-sm text-blue-600/90">
        {feature 
          ? `This feature (${feature}) will activate on mainnet launch.`
          : "This feature will activate on mainnet launch."}
      </AlertDescription>
    </Alert>
  );
}
