import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { and, asc, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  appointmentItems,
  appointments,
  salonHours,
  salons,
  staff,
} from '@/lib/db/schema'
import { LiveTicket, type QueueEntry } from '@/components/ticket/LiveTicket'
import { requireUser } from '@/lib/auth/guards'
import { getLiveStatus } from '@/lib/availability/live'
import { runLazyHousekeeping } from '@/lib/availability/housekeeping'
import type { AppointmentInput, HoursInput, StaffInput } from '@/lib/availability/types'
import { getT } from '@/lib/i18n/server'
import { appointmentIdSchema } from '@/lib/validation/booking'

/**
 * `/serial/[id]` — the payoff screen (design-system §5.4).
 *
 * ⚠ AUTHORISATION: the appointment is matched on `customerId = SESSION user`.
 * There is no other way in. A ticket id in a URL is not a capability, and
 * "not yours" and "does not exist" are deliberately the same 404 so the id
 * space cannot be probed.
 */

const LIVE_WINDOW_H = 12

type Params = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('ticket.serial') }
}

export default async function SerialPage({ params }: Params) {
  const user = await requireUser()
  const { id } = await params

  const parsedId = appointmentIdSchema.safeParse(id)
  if (!parsedId.success) notFound()

  const [row] = await db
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
    .where(and(eq(appointments.id, parsedId.data), eq(appointments.customerId, user.id)))
    .limit(1)

  if (!row) notFound()

  const now = new Date()

  // The customer's screen is often the only thing touching this salon's data,
  // so expiry and no-show sweeping happen here too (blueprint §6.7).
  await runLazyHousekeeping(row.salonId, now)

  const [items, chairs, hours, occupying, activity] = await Promise.all([
    db
      .select({
        name: appointmentItems.nameSnapshot,
        priceMinor: appointmentItems.priceMinorSnapshot,
        durationMin: appointmentItems.durationMinSnapshot,
      })
      .from(appointmentItems)
      .where(eq(appointmentItems.appointmentId, row.id)),

    db
      .select({ id: staff.id, name: staff.name, isActive: staff.isActive })
      .from(staff)
      .where(and(eq(staff.salonId, row.salonId), eq(staff.isActive, true)))
      .orderBy(asc(staff.sortOrder), asc(staff.id)),

    db
      .select({
        weekday: salonHours.weekday,
        opensAt: salonHours.opensAt,
        closesAt: salonHours.closesAt,
        isClosed: salonHours.isClosed,
      })
      .from(salonHours)
      .where(eq(salonHours.salonId, row.salonId)),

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
          eq(appointments.salonId, row.salonId),
          inArray(appointments.status, ['pending', 'confirmed', 'in_progress']),
          gt(appointments.endsAt, new Date(now.getTime() - LIVE_WINDOW_H * 3_600_000)),
          lt(appointments.startsAt, new Date(now.getTime() + LIVE_WINDOW_H * 3_600_000)),
        ),
      ),

    db.execute<{ last_activity_at: string | null }>(sql`
      SELECT to_char(MAX(GREATEST(a.started_at, a.completed_at)) AT TIME ZONE 'UTC',
                     'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_activity_at
        FROM appointments a
       WHERE a.salon_id = ${row.salonId}::uuid
    `),
  ])

  const staffInput: StaffInput[] = chairs
  const hoursInput: HoursInput[] = hours
  const appointmentInput: AppointmentInput[] = occupying.map((appointment) => ({
    ...appointment,
    expectedMin: Number(appointment.expectedMin),
  }))
  const lastSeen = activity.rows[0]?.last_activity_at ?? null

  const live = getLiveStatus({
    salon: {
      id: row.salonId,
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
  })

  const entry: QueueEntry = {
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
    chairIndex: Math.max(1, chairs.findIndex((chair) => chair.id === row.staffId) + 1),
    items,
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
    live,
  }

  // The ticket is a HERO, not a full-bleed phone card. Stretched across a
  // 1400px lane it stops reading as a paper token at all, so it keeps a hand's
  // width and takes the vertical space instead — which is what gives the one
  // screen this whole app exists for its presence on a monitor.
  return (
    <div className="rise mx-auto w-full max-w-xl pt-4 lg:max-w-2xl lg:pt-14 lg:pb-10">
      <LiveTicket entry={entry} generatedAt={now.toISOString()} />
    </div>
  )
}
