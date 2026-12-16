import { lazy, Suspense } from "react";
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
import { Loader2 } from "lucide-react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";

// Lazy load pages for code splitting and faster initial load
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

// Loading component
const PageLoader = () => (
  <div className="min-h-svh flex items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
    <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
    <span>Loading Railor Pay</span>
  </div>
);

function Router() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Switch>
        <Route path="/">
          <Suspense fallback={<PageLoader />}>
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
            <Suspense fallback={<PageLoader />}>
              <Login />
            </Suspense>
          </WalletRoute>
        </Route>
        <Route path="/pricing">
          <Suspense fallback={<PageLoader />}>
            <Pricing />
          </Suspense>
        </Route>
        <Route path="/docs">
          <Suspense fallback={<PageLoader />}>
            <Docs />
          </Suspense>
        </Route>
        <Route path="/dashboard">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <Dashboard />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/payment-links">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPaymentLinks />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/qr-codes">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardQRCodes />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/transactions">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPayments />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/payments">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPayments />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/payments/:id">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPaymentDetails />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/invoices">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardInvoices />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/invites">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardInvites />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/subscriptions">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardSubscriptions />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/payouts">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPayouts />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/fees">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardFees />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/integrations">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardIntegrations />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/customers">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardCustomers />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/treasury">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardTreasury />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/bridge">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardBridge />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/reports">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardReports />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/premium">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPremium />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/premium/analytics">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardPremiumAnalytics />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/beta-features">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardBetaFeatures />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/dashboard/settings">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardSettings />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/developers/api-keys">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DevelopersAPIKeys />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/developers/webhooks">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DashboardWebhooks />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/developers/ai-assistant">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <DevelopersAIAssistant />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        <Route path="/customer">
          <Suspense fallback={<PageLoader />}>
            <CustomerPortal />
          </Suspense>
        </Route>
        <Route path="/pay/:id">
          <Suspense fallback={<PageLoader />}>
            <Checkout />
          </Suspense>
        </Route>
        <Route path="/checkout/:id">
          <Suspense fallback={<PageLoader />}>
            <Checkout />
          </Suspense>
        </Route>
        <Route path="/qr/:merchantId">
          <Suspense fallback={<PageLoader />}>
            <QRPayment />
          </Suspense>
        </Route>
        <Route path="/m/:wallet">
          <Suspense fallback={<PageLoader />}>
            <PublicMerchant />
          </Suspense>
        </Route>
        <Route path="/admin/login">
          <Suspense fallback={<PageLoader />}>
            <AdminLogin />
          </Suspense>
        </Route>
        <Route path="/admin/aeo">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/dashboard">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/merchants">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/payments">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/change-requests">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/config">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/email">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/blocklist">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/logs">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/notifications">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/admin/invites">
          <Suspense fallback={<PageLoader />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route path="/activate">
          <WalletRoute>
            <ProtectedRoute>
              <Suspense fallback={<PageLoader />}>
                <ActivateBusiness />
              </Suspense>
            </ProtectedRoute>
          </WalletRoute>
        </Route>
        {/* Subscription checkout routes */}
        <Route path="/subscribe/:subscriptionId">
          <WalletRoute>
            <Suspense fallback={<PageLoader />}>
              <SubscribeCheckout />
            </Suspense>
          </WalletRoute>
        </Route>
        <Route path="/subscribe/:subscriptionId/success">
          <Suspense fallback={<PageLoader />}>
            <SubscribeSuccess />
          </Suspense>
        </Route>
        {/* Invite code route - catch 6-character codes before 404 */}
        <Route path="/:inviteCode">
          {(params: { inviteCode?: string }) => {
            // Check if params and inviteCode exist
            if (!params || !params.inviteCode) {
              return (
                <Suspense fallback={<PageLoader />}>
                  <NotFound />
                </Suspense>
              );
            }
            // Check if it's a valid 4-20 character invite code (A-Z, 0-9)
            const code = params.inviteCode.toUpperCase();
            if (/^[A-Z0-9]{4,20}$/.test(code)) {
              // Redirect to login with invite code
              if (typeof window !== "undefined") {
                window.location.href = `/login?invite=${code}`;
              }
              return <PageLoader />;
            }
            // Otherwise, treat as 404
            return (
              <Suspense fallback={<PageLoader />}>
                <NotFound />
              </Suspense>
            );
          }}
        </Route>
        <Route>
          <Suspense fallback={<PageLoader />}>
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
