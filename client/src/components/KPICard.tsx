import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KPICardProps {
  title: string;
  value: string;
  change?: number;
  changeLabel?: string;
  icon: LucideIcon;
  loading?: boolean;
  isLast?: boolean;
}

export function KPICard({ title, value, change, changeLabel, icon: Icon, loading, isLast }: KPICardProps) {
  const getTrendIcon = () => {
    if (change === undefined || change === 0) return Minus;
    return change > 0 ? TrendingUp : TrendingDown;
  };

  const TrendIcon = getTrendIcon();

  if (loading) {
    return (
      <div className={cn("relative flex-1 rounded-lg bg-card border border-white/[0.08] overflow-hidden")}>
        <div className="relative px-6 py-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-muted/30 animate-pulse" />
            <div className="h-3 w-24 rounded bg-muted/30 animate-pulse" />
          </div>
          <div className="h-9 w-32 rounded bg-muted/30 animate-pulse mb-2" />
          <div className="h-3 w-40 rounded bg-muted/30 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative rounded-lg bg-card border border-white/[0.08] overflow-hidden",
        "transition-all duration-200 hover:border-white/[0.12]"
      )}
      data-testid={`kpi-${title.toLowerCase().replace(/\s+/g, '-')}`}
    >
      {/* Subtle highlight on hover */}
      <div className="absolute inset-0 rounded-lg bg-white/[0.01] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

      <div className="relative px-6 py-6">
        {/* Icon and Label */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-muted/30 flex items-center justify-center flex-shrink-0">
            <Icon className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
            {title}
          </div>
        </div>

        {/* Big Number */}
        <div className="text-3xl font-semibold tracking-tight mb-2 text-foreground">
          {value}
        </div>

        {/* Delta and Label */}
        {change !== undefined && changeLabel && (
          <div className="flex items-center gap-2">
            {change !== 0 && (
              <div className={cn(
                "flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full",
                change > 0
                  ? "text-[#22C55E] bg-[#22C55E]/10"
                  : "text-[#EF4444] bg-[#EF4444]/10"
              )}>
                <TrendIcon className="w-2.5 h-2.5" />
                <span>{Math.abs(change).toFixed(1)}%</span>
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              {changeLabel}
            </div>
          </div>
        )}
        {changeLabel && change === undefined && (
          <div className="text-xs text-muted-foreground">
            {changeLabel}
          </div>
        )}
      </div>
    </div>
  );
}
