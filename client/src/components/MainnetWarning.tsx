import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { isTestnetMode } from "@/config/features";

/** Says plainly when a feature cannot move real money yet. Not shown on mainnet. */
export function MainnetWarning({ feature }: { feature?: string }) {
  if (!isTestnetMode()) return null;
  return <Alert>
    <AlertTitle>Preview only until mainnet</AlertTitle>
    <AlertDescription>{feature
      ? `You can set up ${feature.toLowerCase()} now to try it. Nothing is charged until Arc mainnet launches.`
      : "You can try this now. It starts working for real when Arc mainnet launches."}</AlertDescription>
  </Alert>;
}
