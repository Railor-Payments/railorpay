// CRITICAL: Import SES/lockdown shim FIRST before any other code
// This prevents SES from executing and breaking React.createContext
import "./shims/endo-lockdown";

import React from "react";
import { createRoot } from "react-dom/client";
import { injectSpeedInsights } from "@vercel/speed-insights";
import { referralSource } from "@shared/aeo/metrics";
import App from "./App";
import "./index.css";
// Import flag-icons for proper flag rendering
import "flag-icons/css/flag-icons.min.css";

console.log("[Main] Starting app initialization...");

// Initialize Vercel Speed Insights
try {
  injectSpeedInsights();
} catch (e) {
  console.warn("[Main] Speed insights failed to load (non-critical):", e);
}

// Fail-safe: Check if SES/lockdown is present before React mounts
// This prevents the "can't access property 'createContext' of undefined" error
if (typeof window !== "undefined" && (window as any).lockdown) {
  console.warn(
    "[SES Guard] SES/lockdown detected before React mount. " +
    "Wallet providers will be lazy-loaded after React initialization to prevent conflicts."
  );
}

console.log("[Main] React.createContext available:", typeof React.createContext);
console.log("[Main] React version:", React.version);

const source=referralSource(document.referrer,new URLSearchParams(location.search).get("utm_source")??"");
if (source && !navigator.webdriver && navigator.doNotTrack!=="1" &&
    !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl &&
    /^\/(?:$|pricing|docs|guides\/|compare\/|tools\/|login)/.test(location.pathname)) {
  void fetch("/api/aeo/referral",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({engine:source})}).catch(()=>undefined);
}
const rootElement = document.getElementById("root");
if (rootElement) {
  try {
    console.log("[Main] Creating React root...");
    const root = createRoot(rootElement);
    console.log("[Main] Rendering App...");
    root.render(React.createElement(App));
    console.log("[Main] App render called successfully");
  } catch (error) {
    console.error("[Main] CRITICAL ERROR during React initialization:", error);
    // Show error on page for debugging
    rootElement.innerHTML = `
      <div style="min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;box-sizing:border-box">
        <h1 style="font-size:28px">React Initialization Failed</h1>
        <pre style="white-space:pre-wrap;font-size:13px;opacity:.7">${error instanceof Error ? error.stack : String(error)}</pre>
      </div>
    `;
  }
} else {
  console.error("[Main] CRITICAL: Root element not found!");
}
