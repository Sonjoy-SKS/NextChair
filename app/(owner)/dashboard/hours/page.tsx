import { Suspense } from 'react'
import { and, asc, eq, gte } from 'drizzle-orm'
import { ErrorState } from '@/components/common/ErrorState'
import { LineSkeleton } from '@/components/common/Skeletons'
import { BlocksEditor, type BlockRow } from '@/components/owner/BlocksEditor'
import { HoursEditor, type HoursRow } from '@/components/owner/HoursEditor'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { requireMySalon } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { blocks, salonHours, staff } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'
import type { Salon } from '@/lib/db/schema'
import {
  localDateFor,
  minutesSinceLocalMidnight,
  minutesToTime,
} from '@/lib/utils/time'

/**
 * Two jobs that are really one: when the shop is open every week, and when it
 * is closed on one particular afternoon.
 *
 * ⚠ Blocked time is DYNAMIC — an owner adding a lunch break has to see it
 * appear. `force-dynamic` because this page now reads rows that change on the
 * same visit, where before it only read the weekly hours grid.
 */
export const dynamic = 'force-dynamic'

const DEFAULT_OPENS_AT = '10:00'
const DEFAULT_CLOSES_AT = '21:00'

/** More upcoming breaks than this and the list stops being scannable. */
const BLOCK_LIMIT = 20

export default async function HoursPage() {
  const { salon } = await requireMySalon()
  const t = await getT()

  return (
    <>
      <OwnerScreenHeader
        title={t('hours.title')}
        subtitle={salon.name}
        right={<OpenSwitch salonId={salon.id} isOpenNow={salon.isOpenNow} />}
      />
      <OwnerScreen className="flex flex-col gap-6">
        <Suspense fallback={<DaysSkeleton />}>
          <HoursContent salonId={salon.id} />
        </Suspense>

        {/* Independent read: a slow blocks query must not hold up the seven
            rows an owner actually came here to edit. */}
        <Suspense fallback={<BlocksSkeleton />}>
          <BlocksContent salon={salon} />
        </Suspense>
      </OwnerScreen>
    </>
  )
}

async function HoursContent({ salonId }: { salonId: string }) {
  const t = await getT()
  const days = await loadHours(salonId)

  if (!days) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return <HoursEditor salonId={salonId} hours={days} />
}

async function BlocksContent({ salon }: { salon: Salon }) {
  const t = await getT()
  const data = await loadBlocks(salon)

  if (!data) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return (
    <BlocksEditor
      salonId={salon.id}
      timezone={salon.timezone}
      todayLocalDate={data.todayLocalDate}
      blocks={data.blocks}
      chairs={data.chairs}
    />
  )
}

/** Returns null when the read fails, so no JSX is built inside a try/catch. */
async function loadHours(salonId: string): Promise<HoursRow[] | null> {
  try {
    const rows = await db
      .select({
        weekday: salonHours.weekday,
        opensAt: salonHours.opensAt,
        closesAt: salonHours.closesAt,
        isClosed: salonHours.isClosed,
      })
      .from(salonHours)
      .where(eq(salonHours.salonId, salonId))
      .orderBy(asc(salonHours.weekday))

    // Weekday 0 = Sunday … 6 = Saturday. A salon created before this screen
    // existed might be missing a row; the editor always shows all seven.
    const byWeekday = new Map(rows.map((row) => [row.weekday, row]))
    return Array.from({ length: 7 }, (_, weekday) => {
      const row = byWeekday.get(weekday)
      return {
        weekday,
        // The `time` column hands back `HH:MM:SS`; `<input type="time">` wants `HH:MM`.
        opensAt: row?.opensAt.slice(0, 5) ?? DEFAULT_OPENS_AT,
        closesAt: row?.closesAt.slice(0, 5) ?? DEFAULT_CLOSES_AT,
        isClosed: row?.isClosed ?? false,
      }
    })
  } catch (error) {
    console.error('[dashboard/hours]', error)
    return null
  }
}

type BlocksData = {
  todayLocalDate: string
  blocks: BlockRow[]
  chairs: { id: string; name: string }[]
}

/**
 * Upcoming blocks only: a break that has already finished is history nobody can
 * act on, and showing it would bury the one the owner came here to cancel.
 *
 * ⚠ The two `timestamptz` columns are converted back to a salon-local date and
 * wall clock HERE, using `salon.timezone` — never in the browser. A shop phone
 * set to the wrong timezone would otherwise show Friday's prayer break on
 * Thursday.
 */
async function loadBlocks(salon: Salon): Promise<BlocksData | null> {
  try {
    const now = new Date()

    const [rows, chairs] = await Promise.all([
      db
        .select({
          id: blocks.id,
          staffId: blocks.staffId,
          startsAt: blocks.startsAt,
          endsAt: blocks.endsAt,
          reason: blocks.reason,
        })
        .from(blocks)
        .where(and(eq(blocks.salonId, salon.id), gte(blocks.endsAt, now)))
        .orderBy(asc(blocks.startsAt))
        .limit(BLOCK_LIMIT),
      db
        .select({ id: staff.id, name: staff.name })
        .from(staff)
        .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true)))
        .orderBy(asc(staff.sortOrder), asc(staff.createdAt)),
    ])

    const byId = new Map(chairs.map((chair) => [chair.id, chair.name]))

    return {
      todayLocalDate: localDateFor(now, salon.timezone),
      chairs,
      blocks: rows.map((row) => {
        const localDate = localDateFor(row.startsAt, salon.timezone)
        const startMin = minutesSinceLocalMidnight(row.startsAt, localDate, salon.timezone)
        const endMin = minutesSinceLocalMidnight(row.endsAt, localDate, salon.timezone)

        return {
          id: row.id,
          staffId: row.staffId,
          staffName: row.staffId ? (byId.get(row.staffId) ?? null) : null,
          localDate,
          startsAt: minutesToTime(startMin),
          endsAt: minutesToTime(endMin),
          // Written by the all-day toggle as local midnight → local midnight.
          allDay: startMin <= 0 && endMin - startMin >= 1440,
          reason: row.reason,
        }
      }),
    }
  } catch (error) {
    console.error('[dashboard/hours:blocks]', error)
    return null
  }
}

/** The same seven-row grid the editor renders — see `HoursEditor.ROW_GRID`. */
const ROW_GRID = 'md:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)_9rem_auto] md:gap-3'

function DaysSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <div className={`hidden px-4 md:grid ${ROW_GRID}`}>
        {Array.from({ length: 5 }, (_, i) => (
          <LineSkeleton key={i} w="55%" h="0.7rem" />
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className={`bento grid gap-3 p-4 md:items-center ${ROW_GRID}`}>
            <LineSkeleton w="70%" h="1.25rem" />
            <LineSkeleton h="3.5rem" />
            <LineSkeleton h="3.5rem" />
            <LineSkeleton w="70%" h="2rem" />
            <LineSkeleton w="3.5rem" h="3.5rem" />
          </div>
        ))}
      </div>
    </div>
  )
}

function BlocksSkeleton() {
  return (
    <div aria-hidden="true" className="bento flex flex-col gap-3 p-4">
      <LineSkeleton w="40%" h="1.25rem" />
      <LineSkeleton w="70%" />
      <LineSkeleton h="3.5rem" />
      <LineSkeleton w="35%" h="3.5rem" />
    </div>
  )
}
