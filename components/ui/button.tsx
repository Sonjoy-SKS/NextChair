import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * NextChair button — design system v2 §2, §3.
 *
 * Four variants, no more: primary (enamel fill), secondary (raised chalk),
 * ghost (text), destructive (signal, always behind a confirm).
 *
 * ⚠ PUBLIC API IS FROZEN. Four other surfaces depend on it: the variant names,
 * the size names, and in particular `size="xl"` being exactly `h-16` (64px),
 * which is the owner today-board tap target from the quality floor. Restyle
 * freely inside a variant; never rename one, never change a height.
 *
 * v2 adds three things and changes nothing else:
 *   · press feedback — `active:scale-[0.98]`, killed under reduced motion
 *   · elevation that grows on hover instead of a flat colour swap
 *   · a brand focus ring, so focus reads as designed rather than defaulted
 *
 * `font-medium!` is deliberate: `.t-body` lives outside any cascade layer in
 * globals.css, so an unimportant `font-medium` utility would lose to its
 * `font-weight: 400`.
 */
const buttonVariants = cva(
  "group/button t-body font-medium! relative inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-card)] border border-transparent bg-clip-padding whitespace-nowrap select-none transition-[background-color,border-color,color,box-shadow,transform] duration-[var(--duration-fast)] ease-[var(--ease-out-quint)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none aria-disabled:pointer-events-none aria-disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-enamel text-chalk shadow-[var(--shadow-sm)] hover:bg-enamel-ink hover:shadow-[var(--shadow-lift)]",
        secondary:
          "border-line bg-chalk text-ink shadow-[var(--shadow-xs)] hover:border-slate-soft hover:bg-mirror hover:shadow-[var(--shadow-sm)] aria-expanded:border-slate-soft aria-expanded:bg-mirror",
        ghost:
          "bg-transparent text-ink hover:bg-ink/[0.06] aria-expanded:bg-ink/[0.06]",
        destructive:
          "bg-signal text-chalk shadow-[var(--shadow-sm)] hover:bg-signal-ink hover:shadow-[var(--shadow-lift)]",
      },
      size: {
        sm: "h-10 px-4",
        md: "h-11 px-5",
        lg: "h-14 px-6 text-base!",
        /* 64px — the owner today board measures its tap targets against this. */
        xl: "h-16 px-8 text-lg!",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
