import { LineSkeleton } from '@/components/common/Skeletons'

/**
 * The day view's placeholder (design-system §8: skeletons, not spinners).
 *
 * It lives here rather than inside `loading.tsx` because it is used twice — once
 * by the route-level file, which catches navigation between days, and once by
 * the page's own Suspense boundary, which catches a slow `loadDay()` after the
 * header has already painted. The two must be the same shape or the screen
 * flickers between two different placeholders on one load.
 *
 * ⚠ It has to mirror BOTH layouts, because the screen has two: the chair rail
 * below `lg` and the time grid above it. A rail-shaped skeleton on a laptop
 * relaid the entire screen the moment the data arrived.
 *
 * Carries no copy, so no dictionary and no client bundle.
 */
export function CalendarSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {/* day nav */}
      <div className="bento flex items-center justify-between gap-2 p-1.5">
        <span className="shimmer rounded-card block h-14 w-14" />
        <span className="flex items-center gap-3">
          <LineSkeleton w="8rem" h="1.25rem" />
          <LineSkeleton w="4rem" h="1.75rem" />
        </span>
        <span className="shimmer rounded-card block h-14 w-14" />
      </div>

      {/* below lg — one column per chair */}
      <div className="flex gap-3 overflow-hidden lg:hidden">
        {Array.from({ length: 3 }, (_, column) => (
          <div key={column} className="flex w-[15rem] shrink-0 flex-col gap-2">
            <LineSkeleton w="60%" h="0.7rem" />
            {Array.from({ length: 3 }, (_, row) => (
              <span
                key={row}
                className="shimmer rounded-card block h-[5.5rem] w-full"
                style={{ opacity: 1 - column * 0.25 }}
              />
            ))}
          </div>
        ))}
      </div>

      {/* lg and up — the time grid */}
      <div className="bento hidden min-h-[24rem] lg:block">
        <div className="border-line flex border-b">
          <span className="border-line w-14 shrink-0 border-r" />
          {Array.from({ length: 4 }, (_, column) => (
            <span
              key={column}
              className="border-line flex min-w-[11rem] flex-1 flex-col gap-1.5 border-r px-3 py-3 last:border-r-0"
            >
              <LineSkeleton w="60%" h="1.05rem" />
              <LineSkeleton w="35%" h="0.7rem" />
            </span>
          ))}
        </div>

        <div className="flex" style={{ height: '24rem' }}>
          <span className="border-line w-14 shrink-0 border-r" />
          {Array.from({ length: 4 }, (_, column) => (
            <span
              key={column}
              className="border-line flex min-w-[11rem] flex-1 flex-col gap-3 border-r p-2 last:border-r-0"
              style={{ opacity: 1 - column * 0.18 }}
            >
              <span className="shimmer rounded-ticket block h-20 w-full" />
              <span className="shimmer rounded-ticket block h-12 w-full" />
              <span className="shimmer rounded-ticket block h-16 w-full" />
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default CalendarSkeleton
