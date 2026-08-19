import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Status pill — design system v2 §0.3 ("status is never colour alone").
 * Every variant here still expects text, and usually a shape cue, inside it.
 *
 * v2 keeps the fills — a live status is meant to be loud, and the three fills
 * are the loudest thing on a wait-board row after the number itself. What
 * changed is depth: the filled variants sit on a hairline shadow so they read
 * as enamel badges rather than flat swatches, and the quiet variants moved to
 * `mirror-deep` so they recede against the new pure-white card surface.
 *
 * ⚠ Public API frozen: variant names `free | wait | long | closed | stale |
 * neutral` and the `badgeVariants` export are consumed by WaitBadge and the
 * owner board.
 */
const badgeVariants = cva(
  "group/badge t-meta inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-[var(--radius-pill)] border border-transparent px-2.5 py-1 font-semibold whitespace-nowrap transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-quint)] focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-2 motion-reduce:transition-none [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        /* Free now — এখনই ফাঁকা */
        free: "bg-enamel text-chalk shadow-[var(--shadow-xs)]",
        /* ≤ 20 min — ~১৫ মিনিট */
        wait: "bg-amber text-ink shadow-[var(--shadow-xs)]",
        /* > 20 min — ~৪৫ মিনিট */
        long: "bg-signal text-chalk shadow-[var(--shadow-xs)]",
        /* Closed — বন্ধ */
        closed: "border-line bg-mirror-deep text-slate",
        /* Stale data — last seen 2h ago */
        stale: "border-dashed border-line bg-chalk text-slate",
        /* Anything that isn't a live status */
        neutral: "border-line bg-mirror-deep text-ink",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
)

function Badge({
  className,
  variant = "neutral",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
