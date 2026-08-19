import { Suspense } from 'react'
import { asc, eq } from 'drizzle-orm'
import { ErrorState } from '@/components/common/ErrorState'
import { LineSkeleton } from '@/components/common/Skeletons'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { ServicesEditor, type ServiceRow } from '@/components/owner/ServicesEditor'
import { requireMySalon } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { services } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'

export default async function ServicesPage() {
  const { salon } = await requireMySalon()
  const t = await getT()

  return (
    <>
      <OwnerScreenHeader
        title={t('svc.title')}
        subtitle={salon.name}
        width="wide"
        right={<OpenSwitch salonId={salon.id} isOpenNow={salon.isOpenNow} />}
      />
      {/* `wide`, because at `xl` the editor lays its fields out as a table and a
          48rem column would squeeze five tracks into a phone's worth of room. */}
      <OwnerScreen width="wide">
        {/* Skeletons, not spinners — the DB scales to zero (design-system §8). */}
        <Suspense fallback={<CardsSkeleton />}>
          <ServicesContent salonId={salon.id} />
        </Suspense>
      </OwnerScreen>
    </>
  )
}

async function ServicesContent({ salonId }: { salonId: string }) {
  const t = await getT()
  const rows = await loadServices(salonId)

  // The error state states what happened and offers a way on — it does not
  // apologise (design-system §7.4).
  if (!rows) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return <ServicesEditor salonId={salonId} services={rows} />
}

/** Returns null when the read fails, so no JSX is built inside a try/catch. */
async function loadServices(salonId: string): Promise<ServiceRow[] | null> {
  try {
    return await db
      .select({
        id: services.id,
        name: services.name,
        nameBn: services.nameBn,
        durationMin: services.durationMin,
        priceMinor: services.priceMinor,
        category: services.category,
        isActive: services.isActive,
      })
      .from(services)
      .where(eq(services.salonId, salonId))
      .orderBy(asc(services.sortOrder), asc(services.createdAt))
  } catch (error) {
    console.error('[dashboard/services]', error)
    return null
  }
}

/**
 * Matches the real row layout closely enough that nothing shifts — including at
 * `xl`, where the editor is a table. The track list is the one in
 * `ServicesEditor.ROW_GRID`; if that changes, change this with it.
 */
const ROW_GRID =
  'xl:grid-cols-[minmax(10rem,1.6fr)_10.5rem_10.5rem_minmax(7rem,1fr)_16rem] xl:gap-4'

function CardsSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <div className={`hidden px-4 xl:grid ${ROW_GRID}`}>
        {Array.from({ length: 5 }, (_, i) => (
          <LineSkeleton key={i} w="50%" h="0.7rem" />
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className={`bento grid gap-3 p-4 xl:items-end ${ROW_GRID}`}>
            <div className="flex flex-col gap-3">
              <LineSkeleton h="2.75rem" />
              <LineSkeleton h="2.75rem" />
            </div>
            <LineSkeleton h="3.5rem" />
            <LineSkeleton h="3.5rem" />
            <LineSkeleton h="3.5rem" />
            <LineSkeleton w="60%" h="3.5rem" />
          </div>
        ))}
      </div>
    </div>
  )
}
