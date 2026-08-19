import { NextResponse } from 'next/server'
import { and, asc, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  appointmentItems,
  appointments,
  salonHours,
  salons,
  staff,
} from '@/lib/db/schema'
import { getSessionUser } from '@/lib/auth/guards'
import { getLiveStatus } from '@/lib/availability/live'
import { runLazyHousekeeping } from '@/lib/availability/housekeeping'
import type { AppointmentInput, HoursInput, StaffInput } from '@/lib/availability/types'
import type { QueueEntry, TicketItem } from '@/components/ticket/LiveTicket'

/**
 * `GET /api/me/queue` — the session user's live tickets. Polled every 20 s by
 * `/serial/[id]`, which is why housekeeping runs here too: the customer's
 * screen is often the only thing touching the database for that salon.
 *
 * Authorisation is not a parameter. There is no `?userId=` — the rows are
 * selected by the SESSION user's id and there is no other way to reach them.
 */
export const dynamic = 'force-dynamic'

const ACTIVE_STATUSES = ['pending', 'confirmed', 'in_progress'] as const

/** A finished ticket stays visible for a while so the screen can say "Finished". */
const TAIL_H = 6
const LIVE_WINDOW_H = 12
/** One customer, a handful of salons. The cap is a guard, not a paging scheme. */
const MAX_SALONS = 5

export async function GET() {
  const sessionUser = await getSessionUser()
  if (!sessionUser) {
    return NextResponse.json({ error: 'Log in to see your serial.' }, { status: 401 })
  }

  const now = new Date()
  const tail = new Date(now.getTime() - TAIL_H * 3_600_000)

  // Pass 1 — which salons are involved, so housekeeping runs BEFORE the read
  // that the customer will actually see.
  const involved = await db
    .selectDistinct({ salonId: appointments.salonId })
    .from(appointments)
    .where(
      and(
        eq(appointments.customerId, sessionUser.id),
        inArray(appointments.status, [...ACTIVE_STATUSES]),
        gt(appointments.endsAt, tail),
      ),
    )
    .limit(MAX_SALONS)

  await Promise.all(involved.map((row) => runLazyHousekeeping(row.salonId, now)))

  // Pass 2 — the rows themselves, after housekeeping has had its say.
  const rows = await db
    .select({
      id: appointments.id,
      serial: appointments.serial,
      status: appointments.status,
      kind: appointments.kind,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      localDate: appointments.localDate,
      totalMinor: appointments.totalMinor,
      notes: appointments.notes,
      staffId: appointments.staffId,
      chairName: staff.name,
      salonId: salons.id,
      slug: salons.slug,
      salonName: salons.name,
      salonPhone: salons.phone,
      timezone: salons.timezone,
      area: salons.area,
      lat: salons.lat,
      lng: salons.lng,
      isOpenNow: salons.isOpenNow,
      slotStepMin: salons.slotStepMin,
      bufferMin: salons.bufferMin,
      minLeadMin: salons.minLeadMin,
    })
    .from(appointments)
    .innerJoin(salons, eq(salons.id, appointments.salonId))
    .innerJoin(staff, eq(staff.id, appointments.staffId))
    .where(and(eq(appointments.customerId, sessionUser.id), gt(appointments.endsAt, tail)))
    .orderBy(asc(appointments.startsAt))
    .limit(20)

  if (rows.length === 0) {
    return NextResponse.json(
      { entries: [], generatedAt: now.toISOString() },
      { headers: { 'cache-control': 'no-store' } },
    )
  }

  const appointmentIds = rows.map((row) => row.id)
  const itemRows = await db
    .select({
      appointmentId: appointmentItems.appointmentId,
      name: appointmentItems.nameSnapshot,
      priceMinor: appointmentItems.priceMinorSnapshot,
      durationMin: appointmentItems.durationMinSnapshot,
    })
    .from(appointmentItems)
    .where(inArray(appointmentItems.appointmentId, appointmentIds))

  const itemsByAppointment = new Map<string, TicketItem[]>()
  for (const item of itemRows) {
    const list = itemsByAppointment.get(item.appointmentId) ?? []
    list.push({ name: item.name, priceMinor: item.priceMinor, durationMin: item.durationMin })
    itemsByAppointment.set(item.appointmentId, list)
  }

  const salonIds = [...new Set(rows.map((row) => row.salonId))].slice(0, MAX_SALONS)
  const liveBySalon = new Map<string, Awaited<ReturnType<typeof loadLive>>>()
  await Promise.all(
    salonIds.map(async (salonId) => {
      const row = rows.find((r) => r.salonId === salonId)
      if (!row) return
      liveBySalon.set(salonId, await loadLive(row, now))
    }),
  )

  const entries: QueueEntry[] = rows.map((row) => {
    const bundle = liveBySalon.get(row.salonId)
    return {
      id: row.id,
      serial: row.serial,
      status: row.status,
      kind: row.kind,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      localDate: row.localDate,
      totalMinor: row.totalMinor,
      notes: row.notes,
      chairName: row.chairName,
      chairIndex: bundle?.chairIndex.get(row.staffId) ?? 1,
      items: itemsByAppointment.get(row.id) ?? [],
      salon: {
        id: row.salonId,
        slug: row.slug,
        name: row.salonName,
        phone: row.salonPhone,
        timezone: row.timezone,
        area: row.area,
        lat: row.lat,
        lng: row.lng,
      },
      live: bundle?.live ?? offlineStatus(),
    }
  })

  return NextResponse.json(
    { entries, generatedAt: now.toISOString() },
    { headers: { 'cache-control': 'no-store' } },
  )
}

type SalonRow = {
  salonId: string
  timezone: string
  isOpenNow: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}

/** Live status plus "which chair is this, counting from 1" for the ticket. */
async function loadLive(row: SalonRow, now: Date) {
  const salonId = row.salonId
  const windowStart = new Date(now.getTime() - LIVE_WINDOW_H * 3_600_000)
  const windowEnd = new Date(now.getTime() + LIVE_WINDOW_H * 3_600_000)

  const [chairs, hours, occupying, activity] = await Promise.all([
    db
      .select({ id: staff.id, name: staff.name, isActive: staff.isActive })
      .from(staff)
      .where(and(eq(staff.salonId, salonId), eq(staff.isActive, true)))
      .orderBy(asc(staff.sortOrder), asc(staff.id)),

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
          inArray(appointments.status, [...ACTIVE_STATUSES]),
          gt(appointments.endsAt, windowStart),
          lt(appointments.startsAt, windowEnd),
        ),
      ),

    // The owner's last Start/Done tap. `GREATEST` skips NULLs in Postgres, and
    // `MAX` skips the rows where both are NULL — which is exactly "never acted".
    db.execute<{ last_activity_at: string | null }>(sql`
      SELECT to_char(MAX(GREATEST(a.started_at, a.completed_at)) AT TIME ZONE 'UTC',
                     'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_activity_at
        FROM appointments a
       WHERE a.salon_id = ${salonId}::uuid
    `),
  ])

  const staffInput: StaffInput[] = chairs
  const hoursInput: HoursInput[] = hours
  const appointmentInput: AppointmentInput[] = occupying.map((appointment) => ({
    ...appointment,
    expectedMin: Number(appointment.expectedMin),
  }))

  const chairIndex = new Map<string, number>()
  chairs.forEach((chair, index) => chairIndex.set(chair.id, index + 1))

  const lastSeen = activity.rows[0]?.last_activity_at ?? null

  return {
    chairIndex,
    live: getLiveStatus({
      salon: {
        id: salonId,
        timezone: row.timezone,
        isOpenNow: row.isOpenNow,
        slotStepMin: row.slotStepMin,
        bufferMin: row.bufferMin,
        minLeadMin: row.minLeadMin,
      },
      staff: staffInput,
      salonHours: hoursInput,
      appointments: appointmentInput,
      lastActivityAt: lastSeen === null ? null : new Date(lastSeen),
      now,
    }),
  }
}

/** Never a half-built object: a missing bundle reads as a closed shop. */
function offlineStatus() {
  return {
    isOpen: false,
    totalChairs: 0,
    freeChairs: 0,
    waitMin: 0,
    nowServingSerial: null,
    queueLength: 0,
    confidence: 'stale' as const,
    lastActivityAt: null,
  }
}
