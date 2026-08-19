import { cn } from "@/lib/utils"

/**
 * Skeletons, not spinners — the DB scales to zero (quality floor).
 * `.shimmer` lives in globals.css and is killed by prefers-reduced-motion.
 *
 * v2 rounds to `--radius-field`, which is the radius of the smallest real thing
 * a skeleton ever stands in for. A skeleton rounder than the content it
 * replaces makes the layout jump when the data lands.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("shimmer rounded-[var(--radius-field)]", className)}
      {...props}
    />
  )
}

export { Skeleton }
