import { useState } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle, FlaskConical, Radio, ShieldAlert, X } from "lucide-react";
import { useWorkspaceChecklist, type ChecklistTone } from "@/hooks/useWorkspaceChecklist";
import "./workspace-alerts.css";

const DISMISS_KEY = "railor-pay:mode-notice-dismissed";

const icons: Record<ChecklistTone, typeof AlertTriangle> = {
  danger: ShieldAlert,
  warning: AlertTriangle,
  info: FlaskConical,
};

/**
 * Slim banners under the dashboard header: the most urgent setup step, and
 * which network payments currently use. Pages that already show the step in
 * full (the receiving-address card) hide the duplicate banner.
 */
export function WorkspaceAlerts() {
  const [path] = useLocation();
  const { items, testMode } = useWorkspaceChecklist();
  const [modeDismissed, setModeDismissed] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(DISMISS_KEY) === (testMode ? "test" : "live"),
  );

  const showsAddressCard = path === "/dashboard" || path === "/dashboard/settings";
  const step = items.find((item) => !((item.id === "receiving-address" || item.id === "link-wallet") && showsAddressCard));
  const Icon = step ? icons[step.tone] : null;

  function dismissMode() {
    sessionStorage.setItem(DISMISS_KEY, testMode ? "test" : "live");
    setModeDismissed(true);
  }

  if (!step && modeDismissed && testMode) return null;

  return (
    <div className="ws-alerts" aria-live="polite">
      {step && Icon && (
        <div className="ws-alert" data-tone={step.tone} role={step.tone === "danger" ? "alert" : "status"}>
          <Icon aria-hidden="true" />
          <p>
            <b>{step.title}.</b> <span>{step.detail}</span>
          </p>
          <Link href={step.action.href} className="ws-alert-action">
            {step.action.label}
          </Link>
        </div>
      )}
      {testMode && !modeDismissed && (
        <div className="ws-alert" data-tone="info" role="status">
          <FlaskConical aria-hidden="true" />
          <p>
            <b>Test mode.</b> <span>Payments use Arc Testnet. No real money moves.</span>
          </p>
          <button type="button" className="ws-alert-close" aria-label="Hide test mode notice" onClick={dismissMode}>
            <X />
          </button>
        </div>
      )}
      {!testMode && (
        <div className="ws-alert" data-tone="live" role="status">
          <Radio aria-hidden="true" />
          <p>
            <b>Live mode.</b> <span>Payments use real funds on Arc mainnet. Double-check amounts before you share links.</span>
          </p>
        </div>
      )}
    </div>
  );
}
