import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

/**
 * 44px minimum (quality floor). 16px text on small screens so iOS doesn't zoom
 * the viewport on focus, stepping down to the body size from ≥ md.
 *
 * v2: `--radius-field` (12px) rather than the card radius — a field that is as
 * round as the card containing it stops reading as a field. The recessed well
 * plus an inner sheen on focus is what makes it feel like something you type
 * into. Invalid gets a tint as well as a border, because a 1px red hairline is
 * invisible in Dhaka daylight.
 *
 * `fieldSize` is ADDITIVE and defaults to `default`, which renders byte for
 * byte what this component rendered before it existed. `lg` is 56px — the owner
 * tap-target floor — and exists so those screens can say what they mean instead
 * of overriding the height with `h-14` at every call site. It is NOT called
 * `size`, because `size` is a real `<input>` attribute (character width) and
 * shadowing it would silently break any field that ever needs it.
 *
 * ⚠ Placeholder is `slate`, not `slate-soft`: `slate-soft` is 2.8:1 on chalk,
 * which is below the 3:1 floor even for large text, and a placeholder that
 * carries a format hint ("01712345678") has to be readable.
 */
function Input({
  className,
  type,
  fieldSize = "default",
  ...props
}: React.ComponentProps<"input"> & {
  /** `lg` is the 56px owner floor. Omit for the 44px customer default. */
  fieldSize?: "default" | "lg"
}) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-size={fieldSize}
      className={cn(
        "h-11 w-full min-w-0 rounded-[var(--radius-field)] border border-line bg-chalk px-3.5 text-base text-ink shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,background-color] duration-[var(--duration-fast)] ease-[var(--ease-out-quint)] placeholder:text-slate file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink hover:border-slate-soft focus-visible:border-enamel focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-1 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-mirror-deep disabled:opacity-60 aria-invalid:border-signal aria-invalid:bg-signal-soft aria-invalid:focus-visible:outline-signal motion-reduce:transition-none md:text-[0.9375rem]",
        // Between the base and `className`, so an existing per-call-site `h-14`
        // still wins and nothing that renders today changes.
        fieldSize === "lg" && "h-14",
        className
      )}
      {...props}
    />
  )
}

export { Input }
