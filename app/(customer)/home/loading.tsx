import { BoardSkeleton } from '@/components/salon/BoardSkeleton'
import { LineSkeleton } from '@/components/common/Skeletons'
import { getT } from '@/lib/i18n/server'

/**
 * Skeletons, not spinners (§8). Neon scales to zero, so the first request after
 * a quiet period genuinely takes about half a second — this is what stands in
 * for it. The shapes match the real board at BOTH shapes: the phone's location
 * line and chip rail, and the desktop page head plus the toolbar tile and the
 * card grid, so nothing jumps when the data lands at either width.
 */
export default async function HomeLoading() {
  const t = await getT()

  return (
    <div className="flex flex-col gap-3 pt-3 lg:gap-5 lg:pt-8">
      <span className="sr-only">{t('empty.loading')}</span>

      {/* the desktop page head */}
      <div aria-hidden="true" className="hidden lg:flex lg:flex-col lg:gap-2">
        <LineSkeleton w="22rem" h="2.5rem" />
        <LineSkeleton w="16rem" h="0.85rem" />
      </div>

      {/* the toolbar — a bare row on a phone, a tile from `lg` */}
      <div
        aria-hidden="true"
        className="flex flex-col gap-2 lg:rounded-tile lg:border-line lg:bg-chalk lg:flex-row lg:flex-wrap lg:items-center lg:gap-4 lg:border lg:px-4 lg:py-3 lg:shadow-[var(--shadow-sm)]"
      >
        <div className="flex min-h-11 items-center gap-2">
          <LineSkeleton w="9rem" h="0.9rem" />
          <span className="shimmer rounded-pill block h-11 w-20 shrink-0" />
          <span className="flex-1 lg:hidden" />
          <LineSkeleton w="3.5rem" h="0.9rem" />
        </div>

        {/* The real `SortChips` rail scrolls out of the page gutter; this stood
            in for it as a plain flex row, so at 360px three 7rem chips plus
            their gaps came to 352px inside a 336px column and gave the whole
            loading screen a horizontal scrollbar. Same rail treatment, same
            `lg` reset. */}
        <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-1 lg:mx-0 lg:overflow-visible lg:px-0 lg:py-0">
          <span className="shimmer rounded-pill block h-11 w-28 shrink-0" />
          <span className="shimmer rounded-pill block h-11 w-28 shrink-0" />
          <span className="shimmer rounded-pill block h-11 w-28 shrink-0" />
        </div>
      </div>

      <LineSkeleton w="6rem" h="0.7rem" className="mb-1" />

      <BoardSkeleton rows={6} layout="card" />
    </div>
  )
}
