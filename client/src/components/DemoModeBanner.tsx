/**
 * Demo Mode Banner
 * Shows a banner when running in public demo mode
 */

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function DemoModeBanner() {
  // Check if we're in demo mode by checking the API base URL
  // In the public repo, this should point to localhost or a demo server
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "";
  const isPublicDemo = 
    apiBaseUrl.includes("localhost") || 
    apiBaseUrl.includes("127.0.0.1") ||
    import.meta.env.VITE_DEMO_MODE === "true";

  if (!isPublicDemo) {
    return null;
  }

  return <Alert>
    <AlertTitle>Demo mode. Settlement is simulated.</AlertTitle>
    <AlertDescription>This is the public demo server. Settlement, CCTP bridging and payouts are simulated, and no real transactions run.</AlertDescription>
  </Alert>;
}
