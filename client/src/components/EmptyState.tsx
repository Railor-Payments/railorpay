import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Primary next step. Either a link or a click handler. */
  action?: { label: string; href?: string; onClick?: () => void };
  /** Secondary, quieter link. */
  secondary?: { label: string; href: string };
  compact?: boolean;
}

/** One empty-state look for every dashboard list: icon, plain sentence, next step. */
export function EmptyState({ icon: Icon, title, description, action, secondary, compact }: EmptyStateProps) {
  const actionClass =
    "inline-flex min-h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90";
  return (
    <div className={`flex flex-col items-center text-center ${compact ? "px-4 py-8" : "px-6 py-14"}`}>
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl border bg-[#faf9f7] text-[#5a0124] shadow-[0_1px_2px_#0000000a]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>}
      {(action || secondary) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {action &&
            (action.href ? (
              <Link href={action.href} className={actionClass}>
                {action.label}
              </Link>
            ) : (
              <button type="button" className={actionClass} onClick={action.onClick}>
                {action.label}
              </button>
            ))}
          {secondary && (
            <Link href={secondary.href} className="text-sm font-semibold text-[#5a0124] hover:underline">
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
