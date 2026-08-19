'use client'

import { CountUp } from '@/components/motion'

/**
 * The one place on an admin screen that is allowed to be loud, and it is loud
 * about a number: how much is in front of you.
 *
 * `CountUp` because that number moves — approve a salon with the filter on
 * "Waiting" and the total drops on the next render. It ramps and lands rather
 * than springing, because a count that overshoots shows a figure that was never
 * true (design-system §5).
 *
 * Every string arrives already translated: the page owns the copy, this owns
 * the layout.
 */
export function AdminScreenHeader({
  title,
  lead,
  count,
  countLabel,
}: {
  title: string
  lead: string
  count: number
  /** The unit, e.g. "salons". Already translated. */
  countLabel: string
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="t-display text-ink">{title}</h1>
        {/* Capped so the lead never runs to an unreadable line on a 1920px
            monitor — 70ch is about where the eye starts losing the next row. */}
        <p className="t-body text-slate max-w-[62ch] text-pretty">{lead}</p>
      </div>

      {/* A console stat, not a caption: the number is the fact, so it gets a
          surface of its own rather than floating beside the heading. */}
      <p className="border-line bg-chalk t-meta text-slate flex shrink-0 items-baseline gap-1.5 rounded-[var(--radius-card)] border px-4 py-2 shadow-[var(--shadow-xs)]">
        <CountUp value={count} className="t-num text-ink text-2xl" />
        {countLabel}
      </p>
    </header>
  )
}

export default AdminScreenHeader
