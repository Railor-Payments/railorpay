import { useState } from "react";
import { Link, useLocation } from "wouter";
import { X } from "lucide-react";
import { useWorkspaceChecklist } from "@/hooks/useWorkspaceChecklist";

const DISMISS_KEY = "railor-pay:mode-notice-dismissed";

/**
 * Lines under the top bar: the most urgent setup step, and which network payments
 * currently use. Pages that already show the step in full hide the duplicate.
 */
export function WorkspaceAlerts() {
  const [path] = useLocation();
  const { items, testMode } = useWorkspaceChecklist();
  const [modeDismissed, setModeDismissed] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(DISMISS_KEY) === (testMode ? "test" : "live"),
  );

  const showsAddress = path === "/dashboard" || path === "/dashboard/settings";
  const step = items.find(item => !((item.id === "receiving-address" || item.id === "link-wallet") && showsAddress));

  function dismissMode() {
    sessionStorage.setItem(DISMISS_KEY, testMode ? "test" : "live");
    setModeDismissed(true);
  }

  if (!step && modeDismissed && testMode) return null;

  return <div className="desk-notes" aria-live="polite">
    {step && <div className="desk-note" data-tone={step.tone} role={step.tone === "danger" ? "alert" : "status"}>
      <p><b>{step.title}.</b> {step.detail}</p>
      <Link href={step.action.href}>{step.action.label}</Link>
    </div>}
    {testMode && !modeDismissed && <div className="desk-note" data-tone="info" role="status">
      <p><b>Test mode.</b> Payments use Arc Testnet. No real money moves.</p>
      <button type="button" aria-label="Hide test mode notice" onClick={dismissMode}><X/></button>
    </div>}
    {!testMode && <div className="desk-note" data-tone="live" role="status">
      <p><b>Live mode.</b> Payments use real funds on Arc mainnet. Double-check amounts before you share links.</p>
    </div>}
  </div>;
}
