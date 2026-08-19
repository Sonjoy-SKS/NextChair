"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * v2: a shade heavier and slightly tracked out, so a stack of fields reads as a
 * form rather than as prose. Public API unchanged.
 */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "t-meta flex items-center gap-2 font-semibold text-ink select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Label }
