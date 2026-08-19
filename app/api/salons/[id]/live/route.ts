import { NextResponse } from 'next/server'
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointments, salonHours, salons, staff } from '@/lib/db/schema'
import { getLiveStatus } from '@/lib/availability/live'
import { runLazyHousekeeping } from '@/lib/availability/housekeeping'
import type { AppointmentInput, HoursInput, StaffInput } from '@/lib/availability/types'
import { salonRouteParamsSchema } from '@/lib/validation/booking'

/**
 * `GET /api/salons/[id]/live` — polled every 20 s by the salon page and the
 * customer's ticket.
 *
 * Vercel Hobby runs cron at most once a day, so expiry and cleanup cannot live
 * in a cron job (blueprint §6.7). They run HERE, lazily on read, before the
 * status is computed — otherwise a `pending` row whose start time passed hours
 * ago would still be holding a chair and inflating the wait number.
 */
export const dynamic = 'force-dynamic'

/** The only appointments a live board can possibly care about. */
const WINDOW_H = 12

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const routeParams = salonRouteParamsSchema.safeParse(await params)
  if (!routeParams.success) {
    return NextResponse.json({ error: 'Salon id must be a UUID.' }, { status: 400 })
  }

  const salonId = routeParams.data.id
  const now = new Date()

  const [salon] = await db
    .select({
      id: salons.id,
      timezone: salons.timezone,
      isOpenNow: salons.isOpenNow,
      slotStepMin: salons.slotStepMin,
      bufferMin: salons.bufferMin,
      minLeadMin: salons.minLeadMin,
      status: salons.status,
    })
    .from(salons)
    .where(eq(salons.id, salonId))
    .limit(1)

  if (!salon || salon.status !== 'active') {
    return NextResponse.json({ error: 'That salon is not listed any more.' }, { status: 404 })
  }

  // Cheap and idempotent: three UPDATEs whose WHERE clauses pin the source
  // status, so running them on every poll is a no-op once they have fired.
  await runLazyHousekeeping(salonId, now)

  const live = await loadLiveStatus(salonId, salon, now)

  return NextResponse.json(
    {
      live,
      nowServingSerial: live.nowServingSerial,
      generatedAt: now.toISOString(),
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}

type SalonShape = {
  id: string
  timezone: string
  isOpenNow: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}

async function loadLiveStatus(salonId: string, salon: SalonShape, now: Date) {
  const windowStart = new Date(now.getTime() - WINDOW_H * 3_600_000)
  const windowEnd = new Date(now.getTime() + WINDOW_H * 3_600_000)

  const [chairs, hours, occupying, activity] = await Promise.all([
    db
      .select({ id: staff.id, name: staff.name, isActive: staff.isActive })
      .from(staff)
      .where(and(eq(staff.salonId, salonId), eq(staff.isActive, true))),

    db
      .select({
        weekday: salonHours.weekday,
        opensAt: salonHours.opensAt,
        closesAt: salonHours.closesAt,
        isClosed: salonHours.isClosed,
      })
      .from(salonHours)
      .where(eq(salonHours.salonId, salonId)),

    db
      .select({
        id: appointments.id,
        staffId: appointments.staffId,
        status: appointments.status,
        kind: appointments.kind,
        serial: appointments.serial,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        startedAt: appointments.startedAt,
        completedAt: appointments.completedAt,
        // What the shop SAID it would take — the item snapshots, never the
        // service's current duration.
        expectedMin: sql<number>`COALESCE(
          (SELECT SUM(i.duration_min_snapshot)::int
             FROM appointment_items i
            WHERE i.appointment_id = ${appointments.id}),
          CEIL(EXTRACT(EPOCH FROM (${appointments.endsAt} - ${appointments.startsAt})) / 60)::int)`,
      })
      .from(appointments)
      .where(
        and(
          eq(appointments.salonId, salonId),
          inArray(appointments.status, ['pending', 'confirmed', 'in_progress']),
          gt(appointments.endsAt, windowStart),
          lt(appointments.startsAt, windowEnd),
        ),
      ),

    db.execute<{ last_activity_at: string | null }>(sql`
      SELECT to_char(MAX(GREATEST(a.started_at, a.completed_at)) AT TIME ZONE 'UTC',
                     'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_activity_at
        FROM appointments a
       WHERE a.salon_id = ${salonId}::uuid
    `),
  ])

  const staffInput: StaffInput[] = chairs
  const hoursInput: HoursInput[] = hours
  const appointmentInput: AppointmentInput[] = occupying.map((row) => ({
    ...row,
    expectedMin: Number(row.expectedMin),
  }))

  const lastSeen = activity.rows[0]?.last_activity_at ?? null

  return getLiveStatus({
    salon,
    staff: staffInput,
    salonHours: hoursInput,
    appointments: appointmentInput,
    lastActivityAt: lastSeen === null ? null : new Date(lastSeen),
    now,
  })
}
