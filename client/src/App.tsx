import { lazy, Suspense, useLayoutEffect } from "react";
import { Switch, Route, useLocation } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { WalletRoute } from "@/components/WalletRoute";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { TestModeProvider } from "@/hooks/useTestMode";
import { LazyRainbowKitProvider } from "@/lib/LazyRainbowKitProvider";
import { DemoModeBanner } from "@/components/DemoModeBanner";
import { PageLoad } from "@/components/rail/Track";
import { PageWait } from "@/components/desk/PageWait";
import { night } from "@/lib/night";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";

// Lazy load pages for code splitting and faster initial load
const Desk = lazy(() => import("@/components/desk/Desk").then(part => ({ default: part.Desk })));
const PayResource = lazy(() => import("@/pages/PayResource"));
const Legal = lazy(() => import("@/pages/Legal"));
const Landing = lazy(() => import("@/pages/Landing"));
const Login = lazy(() => import("@/pages/Login"));
const Pricing = lazy(() => import("@/pages/Pricing"));
const Docs = lazy(() => import("@/pages/Docs"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const DashboardPayments = lazy(() => import("@/pages/DashboardPayments"));
const DashboardInvoices = lazy(() => import("@/pages/DashboardInvoices"));
const DashboardInvites = lazy(() => import("@/pages/DashboardInvites"));
const DashboardTreasury = lazy(() => import("@/pages/DashboardTreasury"));
const DashboardPaymentDetails = lazy(() => import("@/pages/DashboardPaymentDetails"));
const DashboardSettings = lazy(() => import("@/pages/DashboardSettings"));
const DashboardPaymentLinks = lazy(() => import("@/pages/DashboardPaymentLinks"));
const DashboardProducts = lazy(() => import("@/pages/DashboardProducts"));
const DashboardProjects = lazy(() => import("@/pages/DashboardProjects"));
const DashboardProject = lazy(() => import("@/pages/DashboardProject"));
const DashboardQRCodes = lazy(() => import("@/pages/DashboardQRCodes"));
const DashboardCustomers = lazy(() => import("@/pages/DashboardCustomers"));
const DashboardReports = lazy(() => import("@/pages/DashboardReports"));
const DashboardBridge = lazy(() => import("@/pages/DashboardBridge"));
const DashboardSubscriptions = lazy(() => import("@/pages/DashboardSubscriptions"));
const DashboardPayouts = lazy(() => import("@/pages/DashboardPayouts"));
const DashboardFees = lazy(() => import("@/pages/DashboardFees"));
const DashboardPremium = lazy(() => import("@/pages/DashboardPremium"));
const DashboardPremiumAnalytics = lazy(() => import("@/pages/DashboardPremiumAnalytics"));
const DashboardIntegrations = lazy(() => import("@/pages/DashboardIntegrations"));
const DashboardBetaFeatures = lazy(() => import("@/pages/DashboardBetaFeatures"));
const DevelopersAPIKeys = lazy(() => import("@/pages/DevelopersAPIKeys"));
const DevelopersAIAssistant = lazy(() => import("@/pages/DevelopersAIAssistant"));
const DashboardWebhooks = lazy(() => import("@/pages/DashboardWebhooks"));
const Checkout = lazy(() => import("@/pages/Checkout"));
const QRPayment = lazy(() => import("@/pages/QRPayment"));
const PublicMerchant = lazy(() => import("@/pages/PublicMerchant"));
const NotFound = lazy(() => import("@/pages/not-found"));
const AdminLogin = lazy(() => import("@/pages/AdminLogin"));
const AdminDashboard = lazy(() => import("@/pages/AdminDashboard"));
const ActivateBusiness = lazy(() => import("@/pages/ActivateBusiness"));
const SubscribeCheckout = lazy(() => import("@/pages/SubscribeCheckout"));
const SubscribeSuccess = lazy(() => import("@/pages/SubscribeSuccess"));
const CustomerPortal = lazy(() => import("@/pages/CustomerPortal"));

/** Merchant pages share one frame, so the navigation stays in place while the page changes. */
function Workspace() {
  return (
    <WalletRoute>
      <ProtectedRoute>
        <Suspense fallback={<PageLoad />}>
          <Desk>
            <Suspense fallback={<PageWait />}>
              <Switch>
                <Route path="/dashboard"><Dashboard /></Route>
                <Route path="/dashboard/payment-links"><DashboardPaymentLinks /></Route>
                <Route path="/dashboard/products"><DashboardProducts /></Route>
                <Route path="/dashboard/projects"><DashboardProjects /></Route>
                <Route path="/dashboard/projects/:id"><DashboardProject /></Route>
                <Route path="/dashboard/qr-codes"><DashboardQRCodes /></Route>
                <Route path="/dashboard/transactions"><DashboardPayments /></Route>
                <Route path="/dashboard/payments"><DashboardPayments /></Route>
                <Route path="/dashboard/payments/:id"><DashboardPaymentDetails /></Route>
                <Route path="/dashboard/invoices"><DashboardInvoices /></Route>
                <Route path="/dashboard/invites"><DashboardInvites /></Route>
                <Route path="/dashboard/subscriptions"><DashboardSubscriptions /></Route>
                <Route path="/dashboard/payouts"><DashboardPayouts /></Route>
                <Route path="/dashboard/fees"><DashboardFees /></Route>
                <Route path="/dashboard/integrations"><DashboardIntegrations /></Route>
                <Route path="/dashboard/customers"><DashboardCustomers /></Route>
                <Route path="/dashboard/treasury"><DashboardTreasury /></Route>
                <Route path="/dashboard/bridge"><DashboardBridge /></Route>
                <Route path="/dashboard/reports"><DashboardReports /></Route>
                <Route path="/dashboard/premium"><DashboardPremium /></Route>
                <Route path="/dashboard/premium/analytics"><DashboardPremiumAnalytics /></Route>
                <Route path="/dashboard/beta-features"><DashboardBetaFeatures /></Route>
                <Route path="/dashboard/settings"><DashboardSettings /></Route>
                <Route path="/developers/api-keys"><DevelopersAPIKeys /></Route>
                <Route path="/developers/webhooks"><DashboardWebhooks /></Route>
                <Route path="/developers/ai-assistant"><DevelopersAIAssistant /></Route>
                <Route><NotFound /></Route>
              </Switch>
            </Suspense>
          </Desk>
        </Suspense>
      </ProtectedRoute>
    </WalletRoute>
  );
}

// Plain words people type or guess. They are pages, not invite codes.
const notInvites = new Set("ABOUT ACCOUNT BLOG CAREERS CHECKOUT COMPARE CONTACT DASHBOARD DEMO DEVELOPERS FEATURES GUIDES HELP HOME INVOICE INVOICES LEGAL PRIVACY PRODUCTS REFUNDS REGISTER SECURITY SIGNIN SIGNUP STATUS SUPPORT TERMS TOOLS".split(" "));

function Router() {
  return (
    <Suspense fallback={<PageLoad />}>
      <Switch>
        <Route path="/">
          <Suspense fallback={<PageLoad />}>
            <Landing />
          </Suspense>
        </Route>
        <Route path="/guides/:slug"><PayResource /></Route>
        <Route path="/compare/:slug"><PayResource /></Route>
        <Route path="/tools/:slug"><PayResource /></Route>
        <Route path="/legal/privacy"><Legal kind="privacy" /></Route>
        <Route path="/legal/terms"><Legal kind="terms" /></Route>
        <Route path="/legal/refunds"><Legal kind="refunds" /></Route>
        <Route path="/login">
          <WalletRoute>
            <Suspense fallback={<PageLoad />}>
              <Login />
            </Suspense>
          </WalletRoute>
        </Route>
        <Route path="/pricing">
          <Suspense fallback={<PageLoad />}>
            <Pricing />
          </Suspense>
        </Route>
        <Route path="/docs">
          <Suspense fallback={<PageLoad />}>
            <Docs />
          </Suspense>
        </Route>
        <Route path="/dashboard/*?"><Workspace /></Route>
        <Route path="/developers/*?"><Workspace /></Route>
        <Route path="/customer">
          <Suspense fallback={<PageLoad />}>
            <CustomerPortal />
          </Suspense>
        </Route>
        <Route path="/pay/:id">
          <Suspense fallback={<PageLoad />}>
            <Checkout />
          </Suspense>
        </Route>
        <Route path="/checkout/:id">
          <Suspense fallback={<PageLoad />}>
            <Checkout />
          </Suspense>
        </Route>
        <Route path="/qr/:merchantId">
          <Suspense fallback={<PageLoad />}>
            <QRPayment />
          </Suspense>
        </Route>
        <Route path="/m/:wallet">
          <Suspense fallback={<PageLoad />}>
            <PublicMerchant />
          </Suspense>
        </Route>
        <Route path="/admin/login">
          <Suspense fallback={<PageLoad />}>
            <AdminLogin />
          </Suspense>
        </Route>
        <Route path="/admin/:section">
          <Suspense fallback={<PageLoad />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/activate">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoad />}>
                <ActivateBusiness />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        {/* Subscription checkout routes */}
        <Route path="/subscribe/:subscriptionId">
          <WalletRoute>
            <Suspense fallback={<PageLoad />}>
              <SubscribeCheckout />
            </Suspense>
          </WalletRoute>
        </Route>
        <Route path="/subscribe/:subscriptionId/success">
          <Suspense fallback={<PageLoad />}>
            <SubscribeSuccess />
          </Suspense>
        </Route>
        {/* Invite code route - catch 6-character codes before 404 */}
        <Route path="/:inviteCode">
          {(params: { inviteCode?: string }) => {
            // Check if params and inviteCode exist
            if (!params || !params.inviteCode) {
              return (
                <Suspense fallback={<PageLoad />}>
                  <NotFound />
                </Suspense>
              );
            }
            // Check if it's a valid 4-20 character invite code (A-Z, 0-9)
            const code = params.inviteCode.toUpperCase();
            if (/^[A-Z0-9]{4,20}$/.test(code) && !notInvites.has(code)) {
              // Redirect to login with invite code
              if (typeof window !== "undefined") {
                window.location.href = `/login?invite=${code}`;
              }
              return <PageLoad />;
            }
            // Otherwise, treat as 404
            return (
              <Suspense fallback={<PageLoad />}>
                <NotFound />
              </Suspense>
            );
          }}
        </Route>
        <Route>
          <Suspense fallback={<PageLoad />}>
            <NotFound />
          </Suspense>
        </Route>
      </Switch>
    </Suspense>
  );
}

function App() {
  const [path] = useLocation();
  const publicPage = ["/", "/pricing", "/docs"].includes(path) || ["/legal/", "/qr/", "/guides/", "/compare/", "/tools/"].some(prefix => path.startsWith(prefix));

  // The workspace is dark, the site and checkout are light. Set on <html> so menus and dialogs follow.
  useLayoutEffect(() => { document.documentElement.classList.toggle("dark", night(path)); }, [path]);

  // Only initialize in browser environment
  if (typeof window === 'undefined') {
    return null;
  }

  if (publicPage) {
    return <QueryClientProvider client={queryClient}><TooltipProvider><DemoModeBanner /><Router /></TooltipProvider></QueryClientProvider>;
  }

  return (
    <LazyRainbowKitProvider>
      <TestModeProvider>
        <TooltipProvider>
          <Toaster />
          <DemoModeBanner />
          <Router />
          <SpeedInsights />
          <Analytics />
        </TooltipProvider>
      </TestModeProvider>
    </LazyRainbowKitProvider>
  );
}

export default App;
