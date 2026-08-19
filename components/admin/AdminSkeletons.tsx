import { LineSkeleton } from '@/components/common/Skeletons'
import { cn } from '@/lib/utils'

/**
 * Skeletons, not spinners (design-system §7). Neon scales to zero, so the first
 * moderation query after a quiet hour genuinely takes about half a second.
 *
 * Each shape matches the real row's grid and height so nothing shifts when the
 * data lands — including at `xl`, where the real list is a table rather than a
 * stack of cards. A card skeleton that resolved into a table would be a layout
 * jump of several hundred pixels, which is exactly the thing skeletons exist to
 * prevent.
 *
 * No hooks and no copy — the caller owns the live region, so a screen reader
 * hears one thing rather than twenty.
 */

/* ── the screen header ──────────────────────────────────────────────────── */

/**
 * Title, lead and the count stat, at the heights `AdminScreenHeader` actually
 * renders them. One definition rather than the five hand-copied variants this
 * replaces — those had already drifted from the header they stand in for, so
 * the page nudged downwards the moment the count landed.
 */
export function AdminHeaderSkeleton({
  lead = '20rem',
  title = '12rem',
}: {
  lead?: string
  title?: string
}) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3"
    >
      <div className="flex flex-col gap-2.5">
        <LineSkeleton w={title} h="2.25rem" />
        <LineSkeleton w={lead} />
      </div>
      <span className="shimmer block h-[3.25rem] w-32 rounded-[var(--radius-card)]" />
    </div>
  )
}

/* ── the touch card, below xl ───────────────────────────────────────────── */

export function AdminRowSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'bento flex min-h-16 flex-col gap-3 p-4 sm:grid sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1.8fr)_auto_auto] sm:items-center sm:gap-4',
        className,
      )}
    >
      <span className="flex flex-col gap-2">
        <LineSkeleton w="60%" h="1.05rem" />
        <LineSkeleton w="38%" />
      </span>
      <span className="flex flex-col gap-2">
        <LineSkeleton w="55%" />
        <LineSkeleton w="70%" />
      </span>
      <span className="flex gap-4">
        <LineSkeleton w="4rem" />
        <LineSkeleton w="4rem" />
      </span>
      <span className="shimmer block h-7 w-24 rounded-pill" />
    </div>
  )
}

/* ── the console table, xl and up ───────────────────────────────────────── */

/** Same tile, same head strip, same 3.75rem row rhythm as the real table. */
function AdminTableSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="bento">
      <div className="border-line bg-mirror flex h-12 items-center gap-4 border-b px-4">
        {['22%', '20%', '8%', '8%', '11%', '13%'].map((w, i) => (
          <LineSkeleton key={i} w={w} h="0.6rem" />
        ))}
      </div>

      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="border-line flex h-[3.75rem] items-center gap-4 border-b px-4 last:border-b-0"
        >
          <span className="flex w-[22%] flex-col gap-1.5">
            <LineSkeleton w="80%" h="0.8rem" />
            <LineSkeleton w="55%" h="0.6rem" />
          </span>
          <span className="flex w-[20%] flex-col gap-1.5">
            <LineSkeleton w="70%" h="0.6rem" />
            <LineSkeleton w="90%" h="0.6rem" />
          </span>
          <LineSkeleton w="8%" h="0.7rem" />
          <LineSkeleton w="8%" h="0.7rem" />
          <LineSkeleton w="11%" h="0.7rem" />
          <span className="shimmer block h-6 w-[6.5rem] rounded-pill" />
        </div>
      ))}
    </div>
  )
}

/**
 * The list fallback. Both shapes ship and CSS picks one, which is the same
 * trick the real list uses — so the skeleton and the thing it stands in for
 * change shape at exactly the same breakpoint.
 */
export function AdminListSkeleton({ rows = 6 }: { rows?: number }) {
  const count = Math.max(1, rows)

  return (
    <>
      <div aria-hidden="true" className="flex flex-col gap-3 xl:hidden">
        {Array.from({ length: count }, (_, i) => (
          <AdminRowSkeleton key={i} />
        ))}
      </div>

      <div className="hidden xl:block">
        <AdminTableSkeleton rows={count} />
      </div>
    </>
  )
}

/** The search field and the chip rail, held inside the real toolbar tile. */
export function AdminFiltersSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="bento flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center lg:gap-5"
    >
      <div className="flex items-center gap-2 lg:w-[22rem] lg:shrink-0">
        <span className="shimmer block h-11 flex-1 rounded-[var(--radius-field)]" />
        <span className="shimmer block h-11 w-24 rounded-[var(--radius-card)]" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="shimmer block h-11 w-24 shrink-0 rounded-pill" />
        ))}
      </div>
    </div>
  )
}

/** The detail page: cover, decision tile, then the two-column body. */
export function AdminDetailSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <span className="shimmer block h-6 w-28 rounded-pill" />
      <span className="shimmer block h-44 w-full rounded-[var(--radius-tile)] sm:h-56 lg:h-64 xl:h-72" />

      <div className="bento flex flex-col gap-3 p-5 lg:p-6">
        <LineSkeleton w="35%" h="1.3rem" />
        <LineSkeleton w="55%" />
        <span className="shimmer mt-2 block h-14 w-44 rounded-[var(--radius-card)]" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12 xl:gap-5">
        <div className="flex flex-col gap-4 xl:col-span-7 xl:gap-5">
          {[0, 1].map((i) => (
            <div key={i} className="bento flex flex-col gap-3 p-5">
              <LineSkeleton w="30%" h="1.1rem" />
              <LineSkeleton w="80%" />
              <LineSkeleton w="70%" />
              <LineSkeleton w="60%" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-4 xl:col-span-5 xl:gap-5">
          <div className="bento flex flex-col gap-3 p-5">
            <LineSkeleton w="40%" h="1.1rem" />
            <span className="shimmer block h-72 w-full rounded-[var(--radius-card)]" />
          </div>
        </div>
      </div>
    </div>
  )
}
