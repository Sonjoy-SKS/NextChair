"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"

import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"

/**
 * 20px box, but the `after:` pseudo-element pushes the hit area out to 44px
 * in both axes (§8).
 */
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-5 shrink-0 items-center justify-center rounded-[7px] border border-line bg-chalk text-chalk shadow-[var(--shadow-xs)] transition-[background-color,border-color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out-quint)] after:absolute after:-inset-3 after:content-[''] hover:border-slate-soft focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 group-has-disabled/field:opacity-50 aria-invalid:border-signal data-checked:border-enamel data-checked:bg-enamel data-checked:text-chalk data-checked:shadow-[var(--shadow-sm)] data-indeterminate:border-enamel data-indeterminate:bg-enamel motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-4"
      >
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
