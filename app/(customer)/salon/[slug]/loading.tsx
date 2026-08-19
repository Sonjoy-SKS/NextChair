import { LineSkeleton } from '@/components/common/Skeletons'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { getT } from '@/lib/i18n/server'

/**
 * Skeletons, not spinners (§8) — PGlite/Neon scale to zero, so the first
 * request after a quiet period is genuinely slow. The shapes below match the
 * real salon page at both widths: one stacked column on a phone, and from `lg`
 * the same two-column split the loaded page uses, with the booking panel
 * blocked out on the right. Getting the columns wrong here would move the whole
 * page sideways the moment the data landed.
 */
export default async function SalonLoading() {
  const t = await getT()

  return (
    <div className="flex flex-col gap-6 pb-4 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-8 lg:pt-6 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-10">
      <span className="sr-only">{t('empty.loading')}</span>

      <div aria-hidden="true" className="flex min-w-0 flex-col gap-6">
        <div className="shimmer rounded-b-tile -mx-3 aspect-video lg:rounded-tile lg:mx-0 lg:aspect-[21/9]" />

        <div className="flex flex-col gap-2.5">
          <LineSkeleton w="70%" h="1.5rem" />
          <span className="shimmer rounded-pill block h-7 w-28" />
          <LineSkeleton w="35%" />
        </div>

        <SerialTicket
          variant="stub"
          className="flex items-center justify-between gap-3 lg:hidden"
        >
          <LineSkeleton w="7rem" h="1.75rem" />
          <LineSkeleton w="4rem" />
        </SerialTicket>

        <div className="flex flex-col gap-3">
          <LineSkeleton w="5rem" h="0.7rem" />
          <div className="bento divide-line-soft flex flex-col divide-y">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex min-h-14 items-center gap-3 py-3 pr-4 pl-5">
                <span className="shimmer rounded-field size-6 shrink-0" />
                <LineSkeleton w="42%" />
                <span className="flex-1" />
                <LineSkeleton w="3.5rem" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <LineSkeleton w="6rem" h="0.7rem" />
          <span className="shimmer rounded-card block h-13 w-full lg:w-80" />
          <span className="shimmer rounded-tile block h-40 w-full" />
        </div>
      </div>

      {/* the sticky booking panel */}
      <div aria-hidden="true" className="bento hidden flex-col gap-4 p-5 lg:flex">
        <LineSkeleton w="5rem" h="0.7rem" />
        <span className="shimmer rounded-card block h-[7.25rem] w-full" />
        <span className="shimmer rounded-card block h-20 w-full" />
        <LineSkeleton w="80%" />
        <span className="shimmer rounded-card block h-14 w-full" />
      </div>
    </div>
  )
}
