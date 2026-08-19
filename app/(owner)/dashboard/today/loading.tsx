import { ChairCardSkeleton, LineSkeleton } from '@/components/common/Skeletons'

/**
 * Skeletons, not spinners (design-system §8) — the database scales to zero, so
 * the first request after a quiet afternoon is slow. This mirrors the real
 * board's layout closely enough that nothing shifts when the data lands.
 *
 * ⚠ Including the HEADER. A light header here and a dark one on the real board
 * meant the top of the screen flipped colour the moment the data arrived. The
 * ground is `--gradient-ink` and the bar is `.glass-dark`, exactly as in
 * `OwnerScreenHeader tone="dark"`.
 *
 * ⚠ And including the DESKTOP SHAPE. The board is a chair grid beside a queue
 * rail above `xl`; a skeleton that was one narrow centred column re-laid the
 * whole screen the instant the data landed, which on a wall tablet reads as the
 * page having crashed and reloaded. Width, gutters, column track and rail width
 * are copied from TodayBoard — if one changes, change both.
 *
 * It carries no copy, so it needs no dictionary and no client bundle.
 */
export default function TodayLoading() {
  return (
    <div className="text-chalk flex flex-1 flex-col" style={{ background: 'var(--gradient-ink)' }}>
      <header className="glass-dark sticky top-0 z-20">
        <div className="sheen">
          <div className="mx-auto flex w-full max-w-[92rem] items-start justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-2 pt-1">
              <LineSkeleton w="9rem" h="1.15rem" className="opacity-30" />
              <LineSkeleton w="12rem" h="0.9rem" className="opacity-20" />
            </div>
            <span
              aria-hidden="true"
              className="shimmer rounded-pill h-14 w-24 opacity-25 lg:hidden"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[92rem] flex-1 flex-col gap-5 px-4 py-5 pb-10 sm:px-6 lg:px-8">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-5">
            <ChairCardSkeleton />
            <ChairCardSkeleton />
            <ChairCardSkeleton />
          </div>

          <div className="flex flex-col gap-4">
            <div className="glass-dark rounded-tile flex flex-col gap-3 px-4 py-3.5">
              <LineSkeleton w="6rem" h="0.7rem" className="opacity-25" />
              <LineSkeleton w="80%" className="opacity-20" />
              <LineSkeleton w="70%" className="opacity-20" />
            </div>

            <span
              aria-hidden="true"
              className="shimmer rounded-card block h-16 w-full opacity-20"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
