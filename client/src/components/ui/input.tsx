import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-[2px] px-3.5 py-2 text-base file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground border border-input bg-[var(--panel)] text-foreground transition-[border-color,box-shadow] duration-150 hover:border-[var(--text-3)] placeholder:text-[var(--text-3)] disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-[var(--bad-dot)] focus-visible:outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--focus)_24%,transparent)]",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
