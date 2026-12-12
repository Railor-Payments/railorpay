/**
 * Smart Checkout Component
 * Auto-detects available payment methods and provides fallback logic
 * Wrapped in ENABLE_SMART_CHECKOUT feature flag
 */

import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Wallet, ArrowLeftRight, AlertCircle, RefreshCw } from "lucide-react";
import { isFeatureEnabled } from "@/config/features";
import { getHumanReadableError } from "@/lib/errorMessages";

interface PaymentMethod {
  id: string;
  name: string;
  type: "wallet" | "upi" | "bridge";
  available: boolean;
  requiresFallback?: boolean;
}

interface SmartCheckoutProps {
  settlementCurrency: string;
  amount: string;
  onMethodSelect: (method: PaymentMethod) => void;
  selectedMethod?: PaymentMethod;
  error?: Error | string | null;
  onRetry?: () => void;
}

export function SmartCheckout({
  settlementCurrency,
  amount,
  onMethodSelect,
  selectedMethod,
  error,
  onRetry,
}: SmartCheckoutProps) {
  const enabled = isFeatureEnabled("ENABLE_SMART_CHECKOUT");
  const [availableMethods, setAvailableMethods] = useState<PaymentMethod[]>([]);
  const [isDetecting, setIsDetecting] = useState(true);

  // Auto-detect available payment methods
  useEffect(() => {
    if (!enabled) return;

    const detectMethods = async () => {
      setIsDetecting(true);
      
      // Default methods (always available)
      const methods: PaymentMethod[] = [
        {
          id: "wallet",
          name: "Wallet",
          type: "wallet",
          available: true,
        },
      ];

      // Check if UPI is enabled (would need backend check)
      // For now, assume UPI is available on testnet
      methods.push({
        id: "upi",
        name: "UPI",
        type: "upi",
        available: true,
      });

      // Check if Bridge/CCTP is available
      // This would check liquidity/availability
      methods.push({
        id: "bridge",
        name: "Bridge (CCTP)",
        type: "bridge",
        available: true, // Would check actual availability
      });

      setAvailableMethods(methods);
      setIsDetecting(false);

      // Auto-select wallet as default
      if (methods.length > 0 && !selectedMethod) {
        onMethodSelect(methods[0]);
      }
    };

    detectMethods();
  }, [enabled, settlementCurrency, amount]);

  if (!enabled) {
    return null; // Feature disabled
  }

  const handleMethodSelect = (method: PaymentMethod) => {
    onMethodSelect(method);
  };

  const handleFallback = () => {
    // Auto-fallback to wallet if other method fails
    const walletMethod = availableMethods.find((m) => m.type === "wallet");
    if (walletMethod) {
      onMethodSelect(walletMethod);
    }
  };

  return (
    <Card className="bg-muted/50 border-border">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Payment Method</span>
          {isDetecting && (
            <Badge variant="secondary" className="text-xs">
              Detecting...
            </Badge>
          )}
        </div>

        {isDetecting ? (
          <div className="text-sm text-muted-foreground">Detecting available payment methods...</div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2">
              {availableMethods.map((method) => (
                <Button
                  key={method.id}
                  variant={selectedMethod?.id === method.id ? "default" : "outline"}
                  className="w-full justify-start h-auto py-2"
                  onClick={() => handleMethodSelect(method)}
                  disabled={!method.available}
                >
                  <div className="flex items-center gap-2 w-full">
                    {method.type === "wallet" && <Wallet className="w-4 h-4" />}
                    {method.type === "bridge" && <ArrowLeftRight className="w-4 h-4" />}
                    <span className="flex-1 text-left">{method.name}</span>
                    {!method.available && (
                      <Badge variant="secondary" className="text-xs">
                        Unavailable
                      </Badge>
                    )}
                  </div>
                </Button>
              ))}
            </div>

            {/* Error with fallback suggestion */}
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  <div className="space-y-2">
                    <p>{getHumanReadableError(error)}</p>
                    {selectedMethod?.type !== "wallet" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleFallback}
                        className="w-full"
                      >
                        <Wallet className="w-3 h-3 mr-1.5" />
                        Try Wallet instead
                      </Button>
                    )}
                    {selectedMethod?.type === "bridge" && onRetry && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                        className="w-full"
                      >
                        <RefreshCw className="w-3 h-3 mr-1.5" />
                        Retry Bridge
                      </Button>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
