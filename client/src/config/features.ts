import { readTestModePreference } from "@/lib/testModeStorage";

/**
 * Centralized Feature Flags System
 * Controls feature availability across the application
 * Defaults to TRUE on testnet except compliance-heavy features
 */

// Detect if we're on testnet (default to true for safety)
const isTestnet = (() => {
  if (typeof window === "undefined") return true;
  const stored = readTestModePreference();
  return stored !== null ? stored : true;
})();

/**
 * Feature Flags Configuration
 * All flags default to TRUE on testnet except compliance-heavy features
 */
export const FEATURES = {
  // Smart Checkout - Auto-detect payment methods with fallback
  ENABLE_SMART_CHECKOUT: import.meta.env.VITE_ENABLE_SMART_CHECKOUT !== "false",
  
  // Payment Orchestration - Enhanced payment tracking and timeline
  ENABLE_PAYMENT_ORCHESTRATION: import.meta.env.VITE_ENABLE_PAYMENT_ORCHESTRATION !== "false",
  
  // Subscriptions V2 - Enhanced subscriptions with pause/resume
  ENABLE_SUBSCRIPTIONS_V2: import.meta.env.VITE_ENABLE_SUBSCRIPTIONS_V2 !== "false",
  
  // UPI / MOA (Merchant of Record) - Experimental feature
  ENABLE_MOA_EXPERIMENTAL: isTestnet || import.meta.env.VITE_ENABLE_MOA === "true",
  
  // Shopping Plugins - Commerce integrations
  ENABLE_SHOPPING_PLUGINS: import.meta.env.VITE_ENABLE_SHOPPING_PLUGINS !== "false",
  
  // FX Conversion Animation - Visual enhancement
  ENABLE_FX_ANIMATION: import.meta.env.VITE_ENABLE_FX_ANIMATION !== "false",
  
  // Webhooks - Webhook management
  ENABLE_WEBHOOKS: import.meta.env.VITE_ENABLE_WEBHOOKS !== "false",
  
  // Demo Fallbacks - Use mock data when backend unavailable
  ENABLE_DEMO_FALLBACKS: isTestnet || import.meta.env.VITE_ENABLE_DEMO_FALLBACKS === "true",
} as const;

/**
 * Check if a feature is enabled
 */
export function isFeatureEnabled(feature: keyof typeof FEATURES): boolean {
  return FEATURES[feature] === true;
}

/**
 * Get all enabled features (for debugging)
 */
export function getEnabledFeatures(): string[] {
  return Object.entries(FEATURES)
    .filter(([_, enabled]) => enabled)
    .map(([name]) => name);
}

/**
 * Check if we're on testnet
 */
export function isTestnetMode(): boolean {
  return isTestnet;
}

/**
 * Check if a feature requires mainnet
 */
export function requiresMainnet(feature: keyof typeof FEATURES): boolean {
  // Features that require mainnet (compliance, banking partnerships, etc.)
  const mainnetOnlyFeatures: (keyof typeof FEATURES)[] = [
    'ENABLE_MOA_EXPERIMENTAL', // Merchant of Record requires compliance
  ];
  
  return mainnetOnlyFeatures.includes(feature) && isTestnet;
}
