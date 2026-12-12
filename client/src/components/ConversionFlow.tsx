/**
 * Conversion Flow Component
 * Displays transparent conversion path for multi-asset payments
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Clock, AlertTriangle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { isFeatureEnabled } from "@/config/features";

interface ConversionFlowProps {
  paymentAsset: string;
  settlementCurrency: "USDC" | "EURC" | "USYC";
  amount: string;
  isTestnet: boolean;
}

interface ConversionEstimate {
  estimatedTime: number;
  estimatedFees: string;
  conversionPath: string;
  steps: string[];
}

export function ConversionFlow({
  paymentAsset,
  settlementCurrency,
  amount,
  isTestnet,
}: ConversionFlowProps) {
  const [showAnimation, setShowAnimation] = useState(false);
  const enableAnimation = isFeatureEnabled("ENABLE_FX_ANIMATION");
  
  // Fetch conversion estimate from backend
  const { data: estimate, isLoading } = useQuery<ConversionEstimate>({
    queryKey: ["/api/payments/conversion-estimate", paymentAsset, settlementCurrency, amount, isTestnet],
    queryFn: async () => {
      const params = new URLSearchParams({
        paymentAsset,
        settlementCurrency,
        amount,
        isTestnet: String(isTestnet),
      });
      const response = await fetch(`/api/payments/conversion-estimate?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch conversion estimate: ${response.statusText}`);
      }
      return await response.json();
    },
    enabled: !!paymentAsset && !!settlementCurrency && !!amount && parseFloat(amount) > 0,
    retry: 1,
  });

  if (isLoading) {
    return (
      <Card className="bg-muted/50">
        <CardContent className="p-4">
          <div className="text-sm text-muted-foreground">Calculating conversion path...</div>
        </CardContent>
      </Card>
    );
  }

  if (!estimate) {
    return null;
  }

  const [asset, chain] = paymentAsset.split("_");
  const requiresSwap = asset !== settlementCurrency;
  const requiresBridge = chain !== "ARC";

  // Trigger animation when estimate loads
  useEffect(() => {
    if (estimate && enableAnimation) {
      setShowAnimation(true);
      const timer = setTimeout(() => setShowAnimation(false), 600);
      return () => clearTimeout(timer);
    }
  }, [estimate, enableAnimation]);

  return (
    <Card className="bg-muted/50 border-border">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Conversion Path</span>
            {isTestnet && (
              <Badge variant="secondary" className="text-xs">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Testnet Mode
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-2 relative">
          <div className="flex items-center gap-2 text-sm relative">
            <Badge variant="outline">{asset}</Badge>
            <span className="text-muted-foreground">on</span>
            <Badge variant="outline">{chain === "ARC" ? "Arc Network" : chain.replace("_", " ")}</Badge>
            
            {/* FX Animation - Flowing gradient */}
            {enableAnimation && showAnimation && requiresSwap && (
              <motion.div
                className="absolute left-0 right-0 h-full pointer-events-none"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.6, ease: "easeInOut" }}
              >
                <div 
                  className="h-full w-full"
                  style={{
                    background: `linear-gradient(90deg, 
                      transparent 0%, 
                      rgba(99, 102, 241, 0.3) 20%, 
                      rgba(99, 102, 241, 0.5) 50%, 
                      rgba(99, 102, 241, 0.3) 80%, 
                      transparent 100%)`,
                    animation: "flow 0.6s ease-in-out",
                  }}
                />
              </motion.div>
            )}
            
            <ArrowRight className="w-4 h-4 text-muted-foreground relative z-10" />
            {requiresSwap && (
              <>
                <Badge variant="outline" className="relative z-10">{settlementCurrency}</Badge>
                <ArrowRight className="w-4 h-4 text-muted-foreground relative z-10" />
              </>
            )}
            {requiresBridge && (
              <>
                <span className="text-muted-foreground relative z-10">Bridge</span>
                <ArrowRight className="w-4 h-4 text-muted-foreground relative z-10" />
              </>
            )}
            <Badge variant="default" className="relative z-10">{settlementCurrency} on Arc</Badge>
          </div>

          {estimate.steps && estimate.steps.length > 0 && (
            <div className="space-y-1 pl-2 border-l-2 border-border">
              {estimate.steps.map((step, index) => (
                <div key={index} className="text-xs text-muted-foreground">
                  {index + 1}. {step}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="w-4 h-4 text-muted-foreground" />
            <span className="text-muted-foreground">Estimated time:</span>
            <span className="font-medium">{estimate.estimatedTime}s</span>
          </div>
          {parseFloat(estimate.estimatedFees) > 0 && (
            <div className="text-sm">
              <span className="text-muted-foreground">Fees: </span>
              <span className="font-medium">{estimate.estimatedFees} {settlementCurrency}</span>
            </div>
          )}
        </div>

        {isTestnet && (
          <div className="text-xs text-muted-foreground bg-yellow-500/10 border border-yellow-500/20 rounded p-2">
            ⚠ Testnet Mode — Conversions are simulated. Settlement logic mirrors production.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

