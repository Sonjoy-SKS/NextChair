import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { CalendarSkeleton } from '@/components/owner/CalendarSkeleton'
import { DayCalendar } from '@/components/owner/DayCalendar'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { requireMySalon } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'
import { loadDay, type DayData } from '@/lib/owner/board'
import type { Salon } from '@/lib/db/schema'
import { localDateFor } from '@/lib/utils/time'

/**
 * The day view. A lighter screen than the board on purpose: normal surface,
 * one column per chair, tap to open. Nothing here polls — a calendar that
 * refreshes under your finger while you read it is worse than one you refresh
 * yourself.
 *
 * ⚠ `loadDay` is a JSON-aggregate query against a database that scales to zero,
 * and it used to be awaited inline with nothing around it: a slow read blocked
 * the whole route with no skeleton, and a failed one threw past this screen to
 * the global error page. Both are handled now — a Suspense boundary for slow,
 * an in-place ErrorState for failed, and `error.tsx` for anything that gets
 * past both.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('owner.calendar') }
}

/** `YYYY-MM-DD` and nothing else — this string is interpolated into SQL as a date. */
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { salon } = await requireMySalon()
  const t = await getT()

  const params = await searchParams
  const requested = typeof params.date === 'string' ? params.date : undefined
  const now = new Date()
  const localDate =
    requested && LOCAL_DATE.test(requested) ? requested : localDateFor(now, salon.timezone)

  return (
    <>
      <OwnerScreenHeader
        title={t('owner.calendarTitle')}
        subtitle={salon.name}
        width="board"
        right={<OpenSwitch salonId={salon.id} isOpenNow={salon.isOpenNow} />}
      />
      <OwnerScreen width="board">
        {/* Keyed on the date so moving a day re-arms the skeleton instead of
            holding the previous day's columns on screen while the next loads. */}
        <Suspense key={localDate} fallback={<CalendarSkeleton />}>
          <DayContent salon={salon} localDate={localDate} now={now} />
        </Suspense>
      </OwnerScreen>
    </>
  )
}

async function DayContent({
  salon,
  localDate,
  now,
}: {
  salon: Salon
  localDate: string
  now: Date
}) {
  const t = await getT()
  const day = await loadDay_(salon, localDate, now)

  if (!day) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return <DayCalendar day={day} />
}

/** Returns null when the read fails, so no JSX is built inside a try/catch. */
async function loadDay_(salon: Salon, localDate: string, now: Date): Promise<DayData | null> {
  try {
    return await loadDay(salon, localDate, now)
  } catch (error) {
    console.error('[dashboard/calendar]', error)
    return null
  }
}
