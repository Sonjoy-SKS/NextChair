import { cn } from '@/lib/utils'

/**
 * The fallback while Leaflet is being fetched. A skeleton, never a spinner
 * (design-system §8) — and it is exactly the height of the real map, so nothing
 * on the screen jumps when the tiles arrive.
 *
 * Carries no copy of its own: `label` arrives already translated, and is only
 * announced to screen readers.
 */
export function MapSkeleton({ label, className }: { label?: string; className?: string }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-live={label ? 'polite' : undefined}
      className={cn(
        'border-line relative h-72 w-full overflow-hidden rounded-[var(--radius-card)] border',
        className,
      )}
    >
      <span aria-hidden="true" className="shimmer absolute inset-0 block" />
      {/* The pin's resting place, so the eye knows where to look. */}
      <span
        aria-hidden="true"
        className="bg-line absolute top-1/2 left-1/2 block size-6 -translate-x-1/2 -translate-y-full rounded-pill"
      />
      {label ? <span className="sr-only">{label}</span> : null}
    </div>
  )
}

export default MapSkeleton
