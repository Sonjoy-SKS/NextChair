import { LineSkeleton } from '@/components/common/Skeletons'
import { SerialTicket } from '@/components/ticket/SerialTicket'

/**
 * Matched to the loaded screen at both widths: title, a segmented control that
 * is full-width on a phone and its own width from `lg`, then the same
 * one/two/three-column grid of serial cards. A skeleton in one column that
 * resolves into three is a page that jumps.
 */
export default function BookingsLoading() {
  return (
    <div aria-hidden className="flex flex-col gap-4 pt-4 lg:gap-6 lg:pt-8">
      <div className="flex flex-col gap-1.5">
        <LineSkeleton w="9rem" h="1.5rem" />
        <LineSkeleton w="14rem" h="0.8rem" />
      </div>

      <span className="shimmer rounded-card block h-13 w-full lg:w-64" />

      {/* Same track shape as `BookingList`'s GRID, `grid-cols-1` included. */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3].map((row) => (
          <SerialTicket key={row} variant="stub" className="flex h-full flex-col gap-3">
            <div className="flex items-start gap-3">
              <span className="shimmer rounded-ticket block h-[3.75rem] w-16 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <LineSkeleton w="60%" h="1.05rem" />
                <LineSkeleton w="45%" />
                <LineSkeleton w="35%" />
              </span>
              <LineSkeleton w="3.5rem" />
            </div>
            {/* No status strip here on purpose. `BookingCard` only prints one
                when `STATUS_LABEL` has a key for the status, and `confirmed`
                — the state almost every row on the default Upcoming tab is in
                — has none. Drawing a 32px pill plus its gap meant every card
                shrank by 44px the moment the real list landed. */}
            <span className="border-line-soft mt-auto flex gap-2 border-t pt-3">
              <span className="shimmer rounded-card block h-10 w-28" />
              <span className="shimmer rounded-card block h-10 w-24" />
            </span>
          </SerialTicket>
        ))}
      </div>
    </div>
  )
}
