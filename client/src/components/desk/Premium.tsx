import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Figures, Pane } from "./parts";
import { Scene } from "./Scene";

export const premiumPerks = ["Your logo in the middle of every QR code", "Premium analytics", "Early access to Labs", "Priority support"];

/** Counts a visit to a Premium page. It never blocks the page. */
export function usePremiumVisit(isPremium: boolean, featureType: string, page: string) {
  useEffect(() => {
    if (!isPremium) return;
    fetch("/api/premium/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ featureType, metadata: { page } }),
    }).catch(() => {});
  }, [isPremium, featureType, page]);
}

/** Shown in place of a Premium page to merchants on the free plan. */
export function PremiumOffer({ title, children }: { title: string; children: string }) {
  return <Scene art="night" at="74% 40%" className="offer" aria-label={title}>
    <div><h2>{title}</h2><p>{children}</p></div>
    <ul>{premiumPerks.map(perk => <li key={perk}>{perk}</li>)}</ul>
    <Button asChild size="lg"><Link href="/pricing">See Premium<ArrowUpRight/></Link></Button>
  </Scene>;
}

export function PremiumUsage({ isPremium }: { isPremium: boolean }) {
  const { data } = useQuery<{ totalUsage: number; byFeature: Record<string, number> }>({
    queryKey: ["/api/premium/usage"],
    enabled: isPremium,
    staleTime: 60 * 1000,
  });
  if (!data) return null;
  const name = (feature: string) => { const words = feature.replace(/_/g, " ").replace(/\b(qr|upi)\b/gi, word => word.toUpperCase()); return words[0].toUpperCase() + words.slice(1); };
  return <Pane title="How often you use Premium" flush>
    <Figures items={[{ label: "All features", value: data.totalUsage }, ...Object.entries(data.byFeature).map(([feature, count]) => ({ label: name(feature), value: count }))]}/>
  </Pane>;
}
