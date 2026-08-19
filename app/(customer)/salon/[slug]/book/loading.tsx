import { LineSkeleton } from '@/components/common/Skeletons'
import { getT } from '@/lib/i18n/server'

/**
 * `/salon/[slug]/book` reads the salon row and the whole live menu before
 * `BookingFlow` can mount, and until this file existed that read showed a blank
 * white screen — the flow's own slot skeleton only appears once its JS has
 * hydrated. Skeletons, not spinners, and never nothing (§8).
 *
 * The shapes match step 2 (the step most arrivals land on, because the salon
 * page hands over `?services=`): header + progress rail, day chips, slot bands,
 * and from `lg` the summary panel that sits beside them.
 */
export default async function BookLoading() {
  const t = await getT()

  return (
    <div className="flex flex-col gap-5 pt-3 lg:pt-8">
      <span className="sr-only">{t('empty.loading')}</span>

      <div aria-hidden="true" className="flex flex-col gap-3 lg:max-w-3xl">
        <div className="flex items-center gap-3">
          <span className="shimmer size-11 shrink-0 rounded-pill" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <LineSkeleton w="55%" h="1.35rem" />
            <LineSkeleton w="38%" />
          </span>
        </div>

        {/* the progress rail */}
        <div className="flex gap-1.5">
          {[0, 1, 2].map((step) => (
            <span key={step} className="shimmer h-1.5 flex-1 rounded-pill" />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-10">
        <div aria-hidden="true" className="flex min-w-0 flex-col gap-5">
          {/* day chips */}
          <div className="no-scrollbar -mx-3 flex gap-2 overflow-hidden px-3 lg:mx-0 lg:flex-wrap lg:px-0">
            {[0, 1, 2, 3, 4].map((day) => (
              <span key={day} className="shimmer rounded-pill block h-12 w-24 shrink-0" />
            ))}
          </div>

          {/* slot bands */}
          {[0, 1].map((band) => (
            <div key={band} className="flex flex-col gap-2">
              <LineSkeleton w="6rem" h="0.7rem" />
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((pill) => (
                  <span key={pill} className="shimmer rounded-ticket block h-12" />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* the running summary */}
        <div aria-hidden="true" className="bento hidden flex-col gap-4 p-5 lg:flex">
          <LineSkeleton w="5rem" h="0.7rem" />
          <LineSkeleton w="70%" h="1.15rem" />
          <span className="shimmer rounded-card block h-16 w-full" />
          <LineSkeleton w="60%" />
          <span className="shimmer rounded-card block h-14 w-full" />
        </div>
      </div>
    </div>
  )
}
