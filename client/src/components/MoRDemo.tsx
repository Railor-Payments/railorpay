/**
 * Merchant of Record (MoR) - Experimental Demo Component
 * 
 * This is a PREVIEW/DEMO feature only. No real payments, settlements, or money movement.
 * Fully isolated and sandboxed for demonstration purposes.
 */

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle2, AlertCircle, Info, Wallet, Clock, Play, ArrowDownUp, TrendingUp, Shield, UserCheck, Building2, Network, ArrowRightLeft, Plug, Link2 } from "lucide-react";
import type { Merchant } from "@shared/schema";

// Demo-only mock data storage (in-memory, isolated)
interface DemoMoRMerchant {
  id: string;
  businessName: string;
  walletAddress: string;
  kycStatus: "not_started" | "pending" | "verified";
  onboardingComplete: boolean;
}

interface DemoPaymentIntent {
  id: string;
  inrAmount: number;
  usdcAmount: string;
  status: "created" | "upi_pending" | "upi_success" | "settlement_queued" | "settled" | "failed";
  createdAt: string;
  upiSuccessAt?: string;
  settlementQueuedAt?: string;
  settledAt?: string;
  merchantWallet?: string;
}

interface MoRDemoProps {
  merchant?: Merchant;
}

export function MoRDemo({ merchant }: MoRDemoProps) {
  // Demo MoR Merchant state (in-memory, isolated)
  const [demoMerchant, setDemoMerchant] = useState<DemoMoRMerchant | null>(() => {
    // Initialize with existing merchant data if available
    if (merchant?.walletAddress) {
      return {
        id: merchant.id || "demo_merchant_1",
        businessName: merchant.name || "Demo Business",
        walletAddress: merchant.walletAddress,
        kycStatus: "verified",
        onboardingComplete: true,
      };
    }
    return null;
  });

  // Demo state (in-memory, isolated)
  const [demoPayments, setDemoPayments] = useState<DemoPaymentIntent[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Liquidity pool demo state
  const [swapDirection, setSwapDirection] = useState<"inr_to_usdc" | "usdc_to_inr">("inr_to_usdc");
  const [swapInput, setSwapInput] = useState<string>("");
  const [swapResult, setSwapResult] = useState<string | null>(null);

  // Cross-chain bridge demo state
  const [bridgeFromChain, setBridgeFromChain] = useState<string>("ethereum");
  const [bridgeToChain, setBridgeToChain] = useState<string>("base");
  const [bridgeAmount, setBridgeAmount] = useState<string>("");
  const [bridgeResult, setBridgeResult] = useState<string | null>(null);

  // Payment provider integration demo state
  const [connectedProviders, setConnectedProviders] = useState<Set<string>>(new Set());
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);

  // Mock exchange rate (same as UPISettlementPreview for consistency)
  const MOCK_EXCHANGE_RATE = 89.50;
  
  // Mock liquidity pool stats (demo only)
  const mockLiquidityStats = {
    totalLiquidityINR: 5000000,
    totalLiquidityUSDC: 55866,
    utilizationRate: 45.2,
    apy: 8.5,
  };

  // Mock bridge stats (demo only)
  const mockBridgeStats = {
    totalBridged: 1250000,
    avgBridgeTime: 3.5,
    successRate: 99.8,
    fee: 0.05,
  };

  // Available chains for bridge preview
  const availableChains = [
    { id: "ethereum", name: "Ethereum", icon: "⛓️" },
    { id: "base", name: "Base", icon: "🔵" },
    { id: "arc", name: "Arc", icon: "🔷" },
  ];

  // Payment providers for integration preview
  const paymentProviders = [
    { 
      id: "paypal", 
      name: "PayPal", 
      icon: "💳", 
      color: "bg-blue-600",
      description: "Accept PayPal payments and settle in USDC"
    },
    { 
      id: "stripe", 
      name: "Stripe", 
      icon: "💜", 
      color: "bg-purple-600",
      description: "Stripe payment gateway integration"
    },
    { 
      id: "razorpay", 
      name: "Razorpay", 
      icon: "🔵", 
      color: "bg-blue-500",
      description: "Indian payment gateway integration"
    },
    { 
      id: "cashfree", 
      name: "Cashfree", 
      icon: "💰", 
      color: "bg-green-600",
      description: "Cashfree payment processing"
    },
    { 
      id: "instamojo", 
      name: "Instamojo", 
      icon: "🟠", 
      color: "bg-orange-600",
      description: "Instamojo payment gateway"
    },
  ];

  // Mock integration stats (demo only) - reactive
  const mockIntegrationStats = useMemo(() => ({
    totalConnected: connectedProviders.size,
    totalTransactions: connectedProviders.size * 1250, // Mock transaction count
    successRate: 99.2,
    avgSettlementTime: 2.3,
  }), [connectedProviders]);

  // Generate demo payment ID
  const generateDemoId = () => `demo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Demo KYC/Onboarding handlers
  const handleStartKYC = () => {
    if (!demoMerchant) {
      setDemoMerchant({
        id: "demo_merchant_1",
        businessName: "Demo Business",
        walletAddress: merchant?.walletAddress || "0x0000000000000000000000000000000000000000",
        kycStatus: "pending",
        onboardingComplete: false,
      });
    } else {
      setDemoMerchant({ ...demoMerchant, kycStatus: "pending" });
    }
  };

  const handleCompleteOnboarding = () => {
    if (demoMerchant) {
      setDemoMerchant({
        ...demoMerchant,
        kycStatus: "verified",
        onboardingComplete: true,
      });
    }
  };

  // Simulate fake payment success with proper MoR status flow
  const handleSimulatePayment = () => {
    if (!demoMerchant?.onboardingComplete) {
      return; // Require onboarding first
    }

    const inrAmount = 1000; // Demo amount
    const usdcAmount = (inrAmount / MOCK_EXCHANGE_RATE).toFixed(6);

    setIsProcessing(true);

    // Simulate MoR payment flow: created → upi_pending → upi_success → settlement_queued
    const paymentId = generateDemoId();
    
    // Step 1: Create payment intent
    const newPayment: DemoPaymentIntent = {
      id: paymentId,
      inrAmount,
      usdcAmount,
      status: "created",
      createdAt: new Date().toISOString(),
      merchantWallet: demoMerchant.walletAddress,
    };

    setDemoPayments((prev) => [newPayment, ...prev]);

    // Step 2: Simulate UPI pending (after 500ms)
    setTimeout(() => {
      setDemoPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId ? { ...p, status: "upi_pending" } : p
        )
      );
    }, 500);

    // Step 3: Simulate UPI success (after 1000ms)
    setTimeout(() => {
      setDemoPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId
            ? { ...p, status: "upi_success", upiSuccessAt: new Date().toISOString() }
            : p
        )
      );
    }, 1000);

    // Step 4: Queue for settlement (after 1500ms)
    setTimeout(() => {
      setDemoPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId
            ? { ...p, status: "settlement_queued", settlementQueuedAt: new Date().toISOString() }
            : p
        )
      );
      setIsProcessing(false);
    }, 1500);
  };

  // Admin action: Mark settlement as completed (demo only)
  const handleMarkSettled = (paymentId: string) => {
    setDemoPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId && p.status === "settlement_queued"
          ? { ...p, status: "settled" as const, settledAt: new Date().toISOString() }
          : p
      )
    );
  };

  // Calculate swap result (preview only) - reactive calculation
  const swapPreview = useMemo(() => {
    const input = parseFloat(swapInput);
    if (isNaN(input) || input <= 0) return null;

    if (swapDirection === "inr_to_usdc") {
      const result = (input / MOCK_EXCHANGE_RATE).toFixed(6);
      return `${result} USDC`;
    } else {
      const result = (input * MOCK_EXCHANGE_RATE).toFixed(2);
      return `₹${result} INR`;
    }
  }, [swapInput, swapDirection]);

  // Handle swap input change
  const handleSwapInputChange = (value: string) => {
    setSwapInput(value);
  };

  // Handle preview swap (shows the calculated result)
  const handlePreviewSwap = () => {
    if (swapPreview) {
      setSwapResult(swapPreview);
    }
  };

  // Calculate bridge preview (demo only)
  const bridgePreview = useMemo(() => {
    const amount = parseFloat(bridgeAmount);
    if (isNaN(amount) || amount <= 0) return null;

    // Mock bridge fee calculation (0.05% + gas estimate)
    const bridgeFee = amount * (mockBridgeStats.fee / 100);
    const estimatedOutput = amount - bridgeFee;
    const estimatedTime = mockBridgeStats.avgBridgeTime;

    return {
      input: amount,
      fee: bridgeFee,
      output: estimatedOutput,
      time: estimatedTime,
    };
  }, [bridgeAmount]);

  // Handle preview bridge
  const handlePreviewBridge = () => {
    if (bridgePreview) {
      const fromChainName = availableChains.find(c => c.id === bridgeFromChain)?.name || bridgeFromChain;
      const toChainName = availableChains.find(c => c.id === bridgeToChain)?.name || bridgeToChain;
      setBridgeResult(
        `${bridgePreview.output.toFixed(6)} USDC on ${toChainName} (estimated ${bridgePreview.time} min)`
      );
    }
  };

  // Handle connect payment provider (demo only)
  const handleConnectProvider = async (providerId: string) => {
    if (connectedProviders.has(providerId)) {
      // Disconnect
      setConnectedProviders(prev => {
        const next = new Set(prev);
        next.delete(providerId);
        return next;
      });
      return;
    }

    // Simulate connection process
    setConnectingProvider(providerId);
    
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    setConnectedProviders(prev => new Set(prev).add(providerId));
    setConnectingProvider(null);
  };

  // Calculate demo stats
  const stats = useMemo(() => {
    const pending = demoPayments.filter((p) => p.status === "settlement_queued").length;
    const settled = demoPayments.filter((p) => p.status === "settled").length;
    const upiSuccess = demoPayments.filter((p) => p.status === "upi_success" || p.status === "settlement_queued" || p.status === "settled").length;
    const totalInr = demoPayments.reduce((sum, p) => sum + p.inrAmount, 0);
    const totalUsdc = demoPayments
      .filter((p) => p.status === "settled")
      .reduce((sum, p) => sum + parseFloat(p.usdcAmount), 0);

    return { pending, settled, upiSuccess, totalInr, totalUsdc };
  }, [demoPayments]);

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Merchant of Record (MoR) - Experimental Demo</CardTitle>
            <span className="text-xl" role="img" aria-label="Indian flag">🇮🇳</span>
            <Badge variant="secondary" className="text-xs">Preview Only</Badge>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Simulated demo of UPI payment flow, INR → USDC settlement, and merchant settlement tracking.
            <strong> No real payments or money movement.</strong>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert className="border-amber-500/20 bg-amber-500/10">
            <Info className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-sm text-amber-600">
              <strong>Experimental Feature:</strong> This is a preview/demo only. All payments, settlements, 
              and conversions are simulated. No real UPI integration, bank connections, or cryptocurrency 
              transfers are involved.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Demo KYC/Onboarding Section */}
      {(!demoMerchant || !demoMerchant.onboardingComplete) && (
        <Card className="border-blue-500/20 bg-blue-500/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-base">MoR Onboarding (Demo)</CardTitle>
              <Badge variant="secondary" className="text-xs">Preview</Badge>
            </div>
            <CardDescription className="text-sm">
              Simulated merchant onboarding and KYC verification for MoR demo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!demoMerchant ? (
              <div className="space-y-3">
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription className="text-sm">
                    Start the demo onboarding process to enable payment simulation.
                  </AlertDescription>
                </Alert>
                <Button onClick={handleStartKYC} className="w-full gap-2">
                  <UserCheck className="w-4 h-4" />
                  Start Demo Onboarding
                </Button>
              </div>
            ) : demoMerchant.kycStatus === "pending" ? (
              <div className="space-y-3">
                <div className="p-4 bg-muted/50 border border-border rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <Building2 className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">{demoMerchant.businessName}</span>
                  </div>
                  <div className="text-sm text-muted-foreground mb-3">
                    KYC Status: <Badge variant="secondary" className="text-xs">Pending Verification</Badge>
                  </div>
                  <Button onClick={handleCompleteOnboarding} className="w-full gap-2">
                    <Shield className="w-4 h-4" />
                    Complete Demo KYC Verification
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Demo Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground mb-1">Pending Settlements</div>
            <div className="text-2xl font-semibold">{stats.pending}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground mb-1">Settled Payments</div>
            <div className="text-2xl font-semibold">{stats.settled}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground mb-1">Total INR (Demo)</div>
            <div className="text-2xl font-semibold">₹{stats.totalInr.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground mb-1">Total USDC (Demo)</div>
            <div className="text-2xl font-semibold">{stats.totalUsdc.toFixed(2)} USDC</div>
          </CardContent>
        </Card>
      </div>

      {/* Payment Simulator */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment Simulator (Preview)</CardTitle>
          <CardDescription className="text-sm">
            Simulate a customer UPI payment. This creates a demo payment record with pending settlement status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 bg-muted/50 border border-border rounded-lg">
            <div className="space-y-1">
              <div className="text-sm font-medium">Demo Payment Amount</div>
              <div className="text-xs text-muted-foreground">
                ₹1,000 INR → ~{((1000 / MOCK_EXCHANGE_RATE).toFixed(2))} USDC (Estimated)
              </div>
            </div>
            <Button
              onClick={handleSimulatePayment}
              disabled={isProcessing || !demoMerchant?.onboardingComplete}
              className="gap-2"
            >
              {isProcessing ? (
                <>
                  <Clock className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Simulate Payment Success
                </>
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            This simulates a customer completing a UPI payment. No real payment is processed.
          </p>
        </CardContent>
      </Card>

      {/* Demo Payment Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Demo Payment Ledger (Preview)</CardTitle>
          <CardDescription className="text-sm">
            Simulated payment records showing pending and settled status. This is demo data only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {demoPayments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Wallet className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p className="text-sm">No demo payments yet. Use the simulator above to create one.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {demoPayments.map((payment) => (
                <div
                  key={payment.id}
                  className={`p-4 border rounded-lg ${
                    payment.status === "settled"
                      ? "bg-primary/5 border-primary/20"
                      : "bg-muted/50 border-border"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Payment #{payment.id.slice(-8)}</span>
                        <Badge
                          variant={
                            payment.status === "settled"
                              ? "default"
                              : payment.status === "settlement_queued"
                              ? "secondary"
                              : payment.status === "upi_success"
                              ? "outline"
                              : "outline"
                          }
                          className="text-xs"
                        >
                          {payment.status === "settled"
                            ? "Settled"
                            : payment.status === "settlement_queued"
                            ? "Settlement Queued"
                            : payment.status === "upi_success"
                            ? "UPI Success"
                            : payment.status === "upi_pending"
                            ? "UPI Pending"
                            : payment.status === "created"
                            ? "Created"
                            : "Pending"}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        ₹{payment.inrAmount.toLocaleString()} INR → {payment.usdcAmount} USDC
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Created: {new Date(payment.createdAt).toLocaleString()}
                        {payment.settledAt && (
                          <> • Settled: {new Date(payment.settledAt).toLocaleString()}</>
                        )}
                      </div>
                    </div>
                    {payment.status === "settlement_queued" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleMarkSettled(payment.id)}
                        className="gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Mark as Settled (Demo)
                      </Button>
                    )}
                    {payment.status === "settled" && (
                      <div className="flex items-center gap-2 text-primary">
                        <CheckCircle2 className="w-5 h-5" />
                        <span className="text-sm font-medium">Settled (Preview)</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mock Liquidity Pool UI */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Mock Liquidity Pool (Preview)</CardTitle>
            <Badge variant="secondary" className="text-xs">Demo Only</Badge>
          </div>
          <CardDescription className="text-sm">
            Preview of how INR ↔ USDC liquidity swaps could work. This is simulated and for demonstration only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Pool Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-muted/50 border border-border rounded-lg">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Total Liquidity (INR)</div>
              <div className="text-sm font-semibold">₹{mockLiquidityStats.totalLiquidityINR.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Total Liquidity (USDC)</div>
              <div className="text-sm font-semibold">{mockLiquidityStats.totalLiquidityUSDC.toLocaleString()} USDC</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Utilization Rate</div>
              <div className="text-sm font-semibold">{mockLiquidityStats.utilizationRate}%</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Estimated APY (Preview)</div>
              <div className="text-sm font-semibold flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                {mockLiquidityStats.apy}%
              </div>
            </div>
          </div>

          {/* Swap Interface */}
          <div className="space-y-4">
            {/* Swap Direction Toggle */}
            <div className="flex items-center justify-center gap-4">
              <Button
                variant={swapDirection === "inr_to_usdc" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setSwapDirection("inr_to_usdc");
                  setSwapInput("");
                }}
              >
                INR → USDC
              </Button>
              <ArrowDownUp className="w-4 h-4 text-muted-foreground" />
              <Button
                variant={swapDirection === "usdc_to_inr" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setSwapDirection("usdc_to_inr");
                  setSwapInput("");
                }}
              >
                USDC → INR
              </Button>
            </div>

            {/* Swap Input */}
            <div className="space-y-2">
              <Label>
                {swapDirection === "inr_to_usdc" ? "Amount (INR)" : "Amount (USDC)"}
              </Label>
              <div className="relative">
                {swapDirection === "inr_to_usdc" && (
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
                )}
                <Input
                  type="number"
                  placeholder={swapDirection === "inr_to_usdc" ? "Enter INR amount" : "Enter USDC amount"}
                  value={swapInput}
                  onChange={(e) => handleSwapInputChange(e.target.value)}
                  className={swapDirection === "inr_to_usdc" ? "pl-8" : ""}
                />
                {swapDirection === "usdc_to_inr" && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                    USDC
                  </span>
                )}
              </div>
            </div>

            {/* Exchange Rate Display */}
            <div className="flex items-center justify-center py-2 px-3 bg-muted/50 border border-border rounded-md">
              <span className="text-xs text-muted-foreground">
                Exchange Rate (Indicative): 1 USDC ≈ ₹{MOCK_EXCHANGE_RATE.toFixed(2)}
              </span>
            </div>

            {/* Swap Result Preview */}
            {swapPreview && (
              <div className="p-4 bg-muted/50 border border-border rounded-lg">
                <div className="text-sm text-muted-foreground mb-1">Estimated Output (Preview)</div>
                <div className="text-xl font-semibold">{swapPreview}</div>
              </div>
            )}

            {/* Preview Swap Button */}
            <Button
              onClick={handlePreviewSwap}
              disabled={!swapPreview}
              className="w-full gap-2"
            >
              <ArrowDownUp className="w-4 h-4" />
              Preview Swap (Demo Only)
            </Button>

            {/* Confirmed Swap Result */}
            {swapResult && (
              <Alert className="border-primary/20 bg-primary/5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <AlertDescription className="text-sm">
                  Swap preview: {swapResult} (This is a demo calculation only, no real swap occurred)
                </AlertDescription>
              </Alert>
            )}

            <Alert className="border-blue-500/20 bg-blue-500/10">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-xs text-blue-600">
                This is a preview calculation only. No real swap or liquidity pool interaction occurs. 
                All amounts, rates, and pool statistics are simulated for demonstration purposes.
              </AlertDescription>
            </Alert>
          </div>
        </CardContent>
      </Card>

      {/* Cross-Chain Bridge Preview */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Cross-Chain Bridge (Preview)</CardTitle>
            <Badge variant="secondary" className="text-xs">Demo Only</Badge>
          </div>
          <CardDescription className="text-sm">
            Preview of how cross-chain asset bridging could work. This is simulated and for demonstration only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Bridge Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-muted/50 border border-border rounded-lg">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Total Bridged (Demo)</div>
              <div className="text-sm font-semibold">{mockBridgeStats.totalBridged.toLocaleString()} USDC</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Avg Bridge Time</div>
              <div className="text-sm font-semibold">{mockBridgeStats.avgBridgeTime} min</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Success Rate</div>
              <div className="text-sm font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-green-500" />
                {mockBridgeStats.successRate}%
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Bridge Fee (Preview)</div>
              <div className="text-sm font-semibold">{mockBridgeStats.fee}%</div>
            </div>
          </div>

          {/* Bridge Interface */}
          <div className="space-y-4">
            {/* Chain Selection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* From Chain */}
              <div className="space-y-2">
                <Label>From Chain</Label>
                <div className="grid grid-cols-2 gap-2">
                  {availableChains.map((chain) => (
                    <Button
                      key={chain.id}
                      variant={bridgeFromChain === chain.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setBridgeFromChain(chain.id);
                        if (bridgeToChain === chain.id) {
                          // Auto-switch to different chain
                          const otherChains = availableChains.filter(c => c.id !== chain.id);
                          setBridgeToChain(otherChains[0]?.id || "base");
                        }
                      }}
                      className="justify-start gap-2"
                    >
                      <span>{chain.icon}</span>
                      <span className="text-xs">{chain.name}</span>
                    </Button>
                  ))}
                </div>
              </div>

              {/* To Chain */}
              <div className="space-y-2">
                <Label>To Chain</Label>
                <div className="grid grid-cols-2 gap-2">
                  {availableChains
                    .filter((chain) => chain.id !== bridgeFromChain)
                    .map((chain) => (
                      <Button
                        key={chain.id}
                        variant={bridgeToChain === chain.id ? "default" : "outline"}
                        size="sm"
                        onClick={() => setBridgeToChain(chain.id)}
                        className="justify-start gap-2"
                      >
                        <span>{chain.icon}</span>
                        <span className="text-xs">{chain.name}</span>
                      </Button>
                    ))}
                </div>
              </div>
            </div>

            {/* Bridge Direction Display */}
            <div className="flex items-center justify-center gap-3 p-4 bg-muted/30 border border-border rounded-lg">
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {availableChains.find(c => c.id === bridgeFromChain)?.name || bridgeFromChain}
                </span>
              </div>
              <ArrowRightLeft className="w-5 h-5 text-muted-foreground" />
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {availableChains.find(c => c.id === bridgeToChain)?.name || bridgeToChain}
                </span>
              </div>
            </div>

            {/* Amount Input */}
            <div className="space-y-2">
              <Label>Amount (USDC)</Label>
              <div className="relative">
                <Input
                  type="number"
                  placeholder="Enter USDC amount to bridge"
                  value={bridgeAmount}
                  onChange={(e) => setBridgeAmount(e.target.value)}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                  USDC
                </span>
              </div>
            </div>

            {/* Bridge Preview */}
            {bridgePreview && (
              <div className="p-4 bg-muted/50 border border-border rounded-lg space-y-2">
                <div className="text-xs text-muted-foreground">Bridge Preview (Estimated)</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Input Amount:</span>
                    <span className="font-medium">{bridgePreview.input.toFixed(6)} USDC</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Bridge Fee ({mockBridgeStats.fee}%):</span>
                    <span className="font-medium text-amber-600">-{bridgePreview.fee.toFixed(6)} USDC</span>
                  </div>
                  <div className="flex justify-between text-sm pt-2 border-t border-border">
                    <span className="text-muted-foreground">Estimated Output:</span>
                    <span className="font-semibold text-lg">{bridgePreview.output.toFixed(6)} USDC</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground pt-1">
                    <span>Estimated Time:</span>
                    <span>~{bridgePreview.time} minutes</span>
                  </div>
                </div>
              </div>
            )}

            {/* Preview Bridge Button */}
            <Button
              onClick={handlePreviewBridge}
              disabled={!bridgePreview}
              className="w-full gap-2"
            >
              <ArrowRightLeft className="w-4 h-4" />
              Preview Bridge (Demo Only)
            </Button>

            {/* Confirmed Bridge Result */}
            {bridgeResult && (
              <Alert className="border-primary/20 bg-primary/5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <AlertDescription className="text-sm">
                  Bridge preview: {bridgeResult} (This is a demo calculation only, no real bridge occurred)
                </AlertDescription>
              </Alert>
            )}

            <Alert className="border-blue-500/20 bg-blue-500/10">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-xs text-blue-600">
                This is a preview calculation only. No real cross-chain bridge or asset transfer occurs. 
                All amounts, fees, and bridge statistics are simulated for demonstration purposes.
              </AlertDescription>
            </Alert>
          </div>
        </CardContent>
      </Card>

      {/* Payment Provider Integration Preview */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Payment Provider Integration (Preview)</CardTitle>
            <Badge variant="secondary" className="text-xs">Demo Only</Badge>
          </div>
          <CardDescription className="text-sm">
            Preview of how payment gateway integrations could work. This is simulated and for demonstration only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Integration Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-muted/50 border border-border rounded-lg">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Connected Providers</div>
              <div className="text-sm font-semibold">{mockIntegrationStats.totalConnected} / {paymentProviders.length}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Total Transactions (Demo)</div>
              <div className="text-sm font-semibold">{mockIntegrationStats.totalTransactions.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Success Rate</div>
              <div className="text-sm font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-green-500" />
                {mockIntegrationStats.successRate}%
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Avg Settlement Time</div>
              <div className="text-sm font-semibold">{mockIntegrationStats.avgSettlementTime}s</div>
            </div>
          </div>

          {/* Payment Provider Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paymentProviders.map((provider) => {
              const isConnected = connectedProviders.has(provider.id);
              const isConnecting = connectingProvider === provider.id;

              return (
                <Card
                  key={provider.id}
                  className={`relative overflow-hidden transition-all ${
                    isConnected
                      ? "border-primary/50 bg-primary/5"
                      : "border-border hover:border-primary/30"
                  }`}
                >
                  <div className={`h-2 ${provider.color}`} />
                  <CardContent className="pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{provider.icon}</span>
                        <div>
                          <div className="font-semibold text-sm">{provider.name}</div>
                          <div className="text-xs text-muted-foreground">{provider.description}</div>
                        </div>
                      </div>
                      {isConnected && (
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                      )}
                    </div>
                    
                    <Button
                      onClick={() => handleConnectProvider(provider.id)}
                      disabled={isConnecting}
                      variant={isConnected ? "outline" : "default"}
                      className="w-full gap-2"
                      size="sm"
                    >
                      {isConnecting ? (
                        <>
                          <Clock className="w-4 h-4 animate-spin" />
                          Connecting...
                        </>
                      ) : isConnected ? (
                        <>
                          <Plug className="w-4 h-4" />
                          Disconnect
                        </>
                      ) : (
                        <>
                          <Link2 className="w-4 h-4" />
                          Connect (Preview)
                        </>
                      )}
                    </Button>

                    {isConnected && (
                      <div className="pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Status:</span>
                          <Badge variant="default" className="text-xs">Connected (Demo)</Badge>
                        </div>
                        <div className="flex items-center justify-between text-xs mt-1">
                          <span className="text-muted-foreground">Settlement:</span>
                          <span className="font-medium">USDC on ARC</span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Integration Preview Info */}
          {connectedProviders.size > 0 && (
            <Alert className="border-primary/20 bg-primary/5">
              <Info className="h-4 w-4 text-primary" />
              <AlertDescription className="text-sm">
                <strong>Preview Mode:</strong> {connectedProviders.size} provider(s) connected in demo mode. 
                In production, connecting a provider would require API credentials and webhook configuration. 
                All connections are simulated and stored in-memory only.
              </AlertDescription>
            </Alert>
          )}

          <Alert className="border-blue-500/20 bg-blue-500/10">
            <Info className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-xs text-blue-600">
              This is a preview interface only. No real payment gateway connections are established. 
              All provider integrations, connection status, and statistics are simulated for demonstration purposes.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      {/* Disclaimer */}
      <Card className="border-amber-500/20 bg-amber-500/5">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-2 text-sm text-amber-600/90">
              <p className="font-medium">Experimental Demo Disclaimer</p>
              <ul className="list-disc list-inside space-y-1 text-xs">
                <li>All payments, settlements, and conversions are simulated and for demonstration purposes only.</li>
                <li>No real UPI integration, bank connections, or cryptocurrency transfers are involved.</li>
                <li>All data is stored in-memory (browser session only) and will be lost on page refresh.</li>
                <li>This feature does not interact with production payment systems or databases.</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
