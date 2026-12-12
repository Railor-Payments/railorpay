import { ReactNode, HTMLAttributes } from "react";

interface AppBackgroundProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className'> {
  children: ReactNode;
  className?: string;
}

export function AppBackground({ children, className = "", ...props }: AppBackgroundProps) {
  return (
    <div className={`relative min-h-screen ${className}`} {...props}>
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10"
        style={{
          background: "radial-gradient(ellipse at 78% 0%, #f3e3db, transparent 50%), hsl(var(--background))",
        }}
      />
      {/* Content */}
      <div className="relative z-0">
        {children}
      </div>
    </div>
  );
}
