import { Suspense } from 'react'
import { asc, eq } from 'drizzle-orm'
import { ErrorState } from '@/components/common/ErrorState'
import { LineSkeleton } from '@/components/common/Skeletons'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { StaffEditor, type StaffRow } from '@/components/owner/StaffEditor'
import { requireMySalon } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { staff } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'

export default async function StaffPage() {
  const { salon } = await requireMySalon()
  const t = await getT()

  return (
    <>
      <OwnerScreenHeader
        title={t('staff.title')}
        subtitle={salon.name}
        width="wide"
        right={<OpenSwitch salonId={salon.id} isOpenNow={salon.isOpenNow} />}
      />
      <OwnerScreen width="wide">
        <Suspense fallback={<RowsSkeleton />}>
          <StaffContent salonId={salon.id} />
        </Suspense>
      </OwnerScreen>
    </>
  )
}

async function StaffContent({ salonId }: { salonId: string }) {
  const t = await getT()
  const rows = await loadStaff(salonId)

  if (!rows) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return <StaffEditor salonId={salonId} staff={rows} />
}

/** Returns null when the read fails, so no JSX is built inside a try/catch. */
async function loadStaff(salonId: string): Promise<StaffRow[] | null> {
  try {
    return await db
      .select({
        id: staff.id,
        name: staff.name,
        isActive: staff.isActive,
        avatarUrl: staff.avatarUrl,
      })
      .from(staff)
      .where(eq(staff.salonId, salonId))
      .orderBy(asc(staff.sortOrder), asc(staff.createdAt))
  } catch (error) {
    console.error('[dashboard/staff]', error)
    return null
  }
}

/** Two-up from `lg`, exactly like the loaded editor — nothing relays on arrival. */
function RowsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <LineSkeleton w="60%" h="0.95rem" />
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="bento flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="shimmer block size-11 rounded-full" />
              <LineSkeleton w="40%" h="0.7rem" />
            </div>
            <LineSkeleton h="2.75rem" />
            <LineSkeleton w="35%" h="3.5rem" />
          </div>
        ))}
      </div>
    </div>
  )
}
