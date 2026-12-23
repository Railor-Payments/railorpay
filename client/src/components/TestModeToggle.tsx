import { useTestMode } from "@/hooks/useTestMode";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Test and live as two words, with one block that slides between them. */
export function TestModeToggle({ forceDemo = false }: { forceDemo?: boolean }) {
  const { testMode, toggleTestMode, canUseLiveMode, isActivated } = useTestMode();
  // Off when the page is demo-only, or when live mode is not open to this merchant yet.
  const disabled = forceDemo || (testMode && !canUseLiveMode);
  const live = !forceDemo && !testMode;
  const reason = forceDemo ? "Labs only works in test mode" : disabled && isActivated === false ? "Complete business activation to use live mode" : "";

  const control = <button type="button" role="switch" aria-checked={live} aria-label="Live mode" className="mode" data-live={live} data-testid="test-mode-toggle" disabled={disabled} onClick={toggleTestMode}>
    <span>Test</span><span>Live</span>
  </button>;

  if (!reason) return control;
  return <Tooltip>
    <TooltipTrigger asChild><span className="inline-flex" tabIndex={0} aria-label={reason}>{control}</span></TooltipTrigger>
    <TooltipContent>{reason}</TooltipContent>
  </Tooltip>;
}
