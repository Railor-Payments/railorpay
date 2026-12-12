import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  // Whitespace-nowrap: Badges should never wrap.
  "whitespace-nowrap inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2" +
  " hover-elevate " ,
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow-xs",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow-xs",
        success:
          "bg-[#ecfdf3] text-[#027a48] border-[#abefc6]",
        danger:
          "bg-[#fef3f2] text-[#b42318] border-[#fecdca]",
        outline: " border [border-color:var(--badge-outline)] shadow-xs",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  // If className contains semantic status classes, don't apply any variant styles
  const hasSemanticClass = className?.includes('status-success') || 
                          className?.includes('status-failed') || 
                          className?.includes('status-error') || 
                          className?.includes('status-pending');
  
  // When semantic classes are present, only apply base styles, not variant styles
  if (hasSemanticClass) {
    return (
      <div 
        className={cn(
          "whitespace-nowrap inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors",
          className
        )} 
        {...props} 
      />
    );
  }
  
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants }
