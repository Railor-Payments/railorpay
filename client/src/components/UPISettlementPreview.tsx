/**
 * UPI → USDC Settlement Preview Component
 * A preview/beta feature to demonstrate how UPI → USDC settlement will work in the future.
 * This is a simulation only - no real money movement.
 */

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { QRCodeCanvas as QRCode } from "qrcode.react";
import { Info, CheckCircle2 } from "lucide-react";
import type { Merchant } from "@shared/schema";

// Mock exchange rate (configurable constant)
const MOCK_EXCHANGE_RATE = 89.50; // 1 USDC ≈ ₹89.50

interface UPISettlementPreviewProps {
  merchant?: Merchant;
}

export function UPISettlementPreview({ merchant }: UPISettlementPreviewProps) {
  const [inrAmount, setInrAmount] = useState<string>("");
  const [isCollected, setIsCollected] = useState(false);

  // Calculate USDC amount from INR
  const usdcAmount = useMemo(() => {
    const inr = parseFloat(inrAmount);
    if (isNaN(inr) || inr <= 0) return null;
    return (inr / MOCK_EXCHANGE_RATE).toFixed(6);
  }, [inrAmount]);

  // Generate QR code data (simulated settlement QR)
  const qrData = useMemo(() => {
    if (!merchant?.walletAddress || !usdcAmount) return null;
    
    // Generate a JSON string that simulates settlement QR data
    // In a real implementation, this would be a structured format for USDC settlement
    return JSON.stringify({
      merchant_wallet_address: merchant.walletAddress,
      usdc_amount: usdcAmount,
      network: "ARC",
      mode: "preview",
    });
  }, [merchant?.walletAddress, usdcAmount]);

  const handleSimulatePayment = () => {
    if (!inrAmount || !usdcAmount) return;
    setIsCollected(true);
  };

  const merchantWalletAddress = merchant?.walletAddress || "";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>UPI → USDC Settlement (Preview)</CardTitle>
          <Badge variant="secondary" className="text-xs">Beta</Badge>
        </div>
        <CardDescription className="text-sm text-muted-foreground">
          Simulated preview of how INR payments could be settled in USDC on ARC Network.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Exchange Rate Info Bar */}
        <div className="flex items-center justify-between py-2.5 px-3 bg-muted/50 border border-border rounded-md">
          <span className="text-sm text-muted-foreground">Exchange Rate (Indicative)</span>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">1 USDC ≈ ₹{MOCK_EXCHANGE_RATE.toFixed(2)}</span>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs">Rates shown are indicative and for preview purposes only.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Card - INR Input */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Customer Pays (INR)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="inr-amount">Amount (₹)</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
                  <Input
                    id="inr-amount"
                    type="number"
                    placeholder="Enter amount (e.g. 89)"
                    value={inrAmount}
                    onChange={(e) => {
                      setInrAmount(e.target.value);
                      setIsCollected(false);
                    }}
                    disabled={isCollected}
                    className="pl-8"
                  />
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                <p>Payment method: UPI (Preview)</p>
              </div>
              <p className="text-xs text-muted-foreground">
                This simulates a customer paying via UPI.
              </p>
            </CardContent>
          </Card>

          {/* Right Card - USDC Output */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Merchant Receives (USDC)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Amount (USDC)</Label>
                <div className={`p-3 rounded-md border ${isCollected ? 'bg-primary/5 border-primary/20' : 'bg-muted/50 border-border'}`}>
                  <div className="text-2xl font-semibold">
                    {usdcAmount ? `${usdcAmount} USDC` : "—"}
                  </div>
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                <p>Settlement network: ARC (Testnet)</p>
              </div>
              <p className="text-xs text-muted-foreground">
                This is the estimated USDC settlement amount.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* QR Code Section */}
        {usdcAmount && merchantWalletAddress && (
          <Card className={`border-border ${isCollected ? 'bg-primary/5 border-primary/20' : ''}`}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Settlement QR (Preview)</CardTitle>
              <CardDescription className="text-sm">
                This QR simulates how a merchant would collect USDC after a successful UPI payment.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-center p-6 bg-background rounded-lg border border-border">
                {qrData && (
                  <QRCode
                    value={qrData}
                    size={200}
                    level="H"
                    includeMargin={true}
                  />
                )}
              </div>
              <div className="text-center space-y-2">
                <p className="text-sm font-medium">Scan to simulate USDC collection (Preview only)</p>
                <p className="text-xs text-muted-foreground">
                  No real funds are transferred. This is a simulated flow for demonstration purposes.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Primary Action Button */}
        {usdcAmount && !isCollected && (
          <Button
            onClick={handleSimulatePayment}
            className="w-full"
            disabled={!inrAmount || !usdcAmount}
          >
            Simulate Payment Collected
          </Button>
        )}

        {/* Success State */}
        {isCollected && (
          <Alert className="border-primary/20 bg-primary/5">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <AlertDescription className="text-sm">
              Payment marked as collected (Preview)
            </AlertDescription>
          </Alert>
        )}

        {/* Disclaimer */}
        <div className="pt-2 border-t border-border">
          <p className="text-xs text-muted-foreground">
            <strong>Disclaimer:</strong> This is a preview feature for demonstration purposes only. 
            No real UPI integration, bank connections, or cryptocurrency withdrawals are involved. 
            All amounts, rates, and transactions are simulated.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
