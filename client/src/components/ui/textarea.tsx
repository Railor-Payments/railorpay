import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[92px] w-full rounded-[2px] px-3.5 py-3 text-base border border-input bg-[var(--panel)] text-foreground transition-[border-color,box-shadow] duration-150 hover:border-[var(--text-3)] placeholder:text-[var(--text-3)] disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-[var(--bad-dot)] focus-visible:outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--focus)_24%,transparent)]",
        className
      )}
      ref={ref}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

export { Textarea }
