import { LineSkeleton } from '@/components/common/Skeletons'
import { CalendarSkeleton } from '@/components/owner/CalendarSkeleton'
import { OwnerScreen } from '@/components/owner/OwnerScreenHeader'

/**
 * `/dashboard/calendar` was the one owner route with no loading state at all.
 * The database scales to zero, so stepping to another day on a cold connection
 * left the PREVIOUS day's columns sitting on screen looking like the answer —
 * the worst possible failure mode for a screen whose whole job is telling the
 * owner what is booked on a given day.
 *
 * The header bar is faked at the real one's height so the columns do not jump
 * when the salon name arrives.
 */
export default function CalendarLoading() {
  return (
    <>
      <div className="glass sticky top-0 z-20">
        <div className="mx-auto flex w-full max-w-[92rem] items-start justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* width="board" — see OwnerScreenHeader. */}
          <div className="flex flex-col gap-2 pt-1">
            <LineSkeleton w="7rem" h="1.15rem" />
            <LineSkeleton w="10rem" h="0.75rem" />
          </div>
          <span aria-hidden="true" className="shimmer rounded-pill h-14 w-24 lg:hidden" />
        </div>
      </div>

      <OwnerScreen width="board">
        <CalendarSkeleton />
      </OwnerScreen>
    </>
  )
}
