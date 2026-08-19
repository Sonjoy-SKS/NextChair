"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

/**
 * The owner master switch gets thumbed, not clicked — 56×32 track with the
 * hit area pushed to 44px tall by the `after:` pseudo-element (§8).
 */
function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-[var(--radius-pill)] p-0.5 transition-colors duration-[var(--duration-base)] ease-[var(--ease-out-quint)] after:absolute after:inset-x-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-2 data-[size=default]:h-8 data-[size=default]:w-14 data-[size=default]:after:-inset-y-1.5 data-[size=sm]:h-7 data-[size=sm]:w-12 data-[size=sm]:after:-inset-y-2 data-checked:bg-enamel data-checked:shadow-[var(--shadow-sm)] data-unchecked:bg-mirror-deep data-unchecked:shadow-[inset_0_0_0_1px_var(--color-line)] aria-invalid:outline-2 aria-invalid:outline-signal data-disabled:cursor-not-allowed data-disabled:opacity-50 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-[var(--radius-pill)] bg-chalk shadow-[var(--shadow-sm)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-quint)] group-data-[size=default]/switch:size-7 group-data-[size=sm]/switch:size-6 group-data-[size=default]/switch:data-checked:translate-x-6 group-data-[size=sm]/switch:data-checked:translate-x-5 data-unchecked:translate-x-0 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
