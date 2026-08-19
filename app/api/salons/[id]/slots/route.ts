import { NextResponse } from 'next/server'
import { and, eq, gt, inArray, lt } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  appointments,
  blocks,
  salonHours,
  salons,
  services,
  staff,
  staffHours,
} from '@/lib/db/schema'
import { getSlots } from '@/lib/availability/slots'
import type {
  AppointmentInput,
  BlockInput,
  HoursInput,
  StaffHoursInput,
  StaffInput,
} from '@/lib/availability/types'
import { instantFromLocal } from '@/lib/utils/time'
import { salonRouteParamsSchema, slotsQuerySchema } from '@/lib/validation/booking'

/**
 * `GET /api/salons/[id]/slots?date=YYYY-MM-DD&serviceIds=a,b`
 *
 * This route exists for one reason: the date changes client-side. Everything
 * else on the salon page is a Server Component reading Drizzle directly, and
 * duplicating a read path is how two screens start disagreeing.
 *
 * ⚠ The duration is recomputed from the `services` rows here too. The client
 * sends ids; it never sends minutes.
 */
export const dynamic = 'force-dynamic'

/** Enough either side of local midnight to catch a shop that closes after it. */
const LOOKBACK_H = 12
const LOOKAHEAD_H = 36

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const routeParams = salonRouteParamsSchema.safeParse(await params)
  if (!routeParams.success) {
    return NextResponse.json({ error: 'Salon id must be a UUID.' }, { status: 400 })
  }

  const url = new URL(request.url)
  const query = slotsQuerySchema.safeParse({
    date: url.searchParams.get('date') ?? '',
    serviceIds: url.searchParams.get('serviceIds') ?? '',
  })
  if (!query.success) {
    return NextResponse.json(
      { error: 'Pass date=YYYY-MM-DD and serviceIds as a comma-separated list of UUIDs.' },
      { status: 400 },
    )
  }

  const salonId = routeParams.data.id
  const { date: localDate, serviceIds } = query.data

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
    return NextResponse.json({ error: 'That salon is not taking bookings.' }, { status: 404 })
  }

  const chosen = await db
    .select({ id: services.id, durationMin: services.durationMin })
    .from(services)
    .where(
      and(
        eq(services.salonId, salonId),
        eq(services.isActive, true),
        inArray(services.id, serviceIds),
      ),
    )

  if (chosen.length !== serviceIds.length) {
    return NextResponse.json(
      { error: 'One of those services is no longer on the menu.' },
      { status: 400 },
    )
  }

  const durationMin = chosen.reduce((sum, s) => sum + s.durationMin, 0)

  const dayStart = instantFromLocal(localDate, 0, salon.timezone)
  const windowStart = new Date(dayStart.getTime() - LOOKBACK_H * 3_600_000)
  const windowEnd = new Date(dayStart.getTime() + LOOKAHEAD_H * 3_600_000)

  const [chairs, hours, chairHours, booked, blocked] = await Promise.all([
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
        staffId: staffHours.staffId,
        weekday: staffHours.weekday,
        startsAt: staffHours.startsAt,
        endsAt: staffHours.endsAt,
      })
      .from(staffHours)
      .innerJoin(staff, eq(staff.id, staffHours.staffId))
      .where(eq(staff.salonId, salonId)),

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

    db
      .select({
        staffId: blocks.staffId,
        startsAt: blocks.startsAt,
        endsAt: blocks.endsAt,
      })
      .from(blocks)
      .where(
        and(
          eq(blocks.salonId, salonId),
          gt(blocks.endsAt, windowStart),
          lt(blocks.startsAt, windowEnd),
        ),
      ),
  ])

  const staffInput: StaffInput[] = chairs
  const hoursInput: HoursInput[] = hours
  const staffHoursInput: StaffHoursInput[] = chairHours
  const blockInput: BlockInput[] = blocked

  // `expectedMin` is only read by the live engine; the slot grid works off the
  // booked window, which is what actually holds the chair.
  const appointmentInput: AppointmentInput[] = booked.map((row) => ({
    ...row,
    expectedMin: Math.max(
      0,
      Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
    ),
  }))

  const day = getSlots({
    salon: {
      id: salon.id,
      timezone: salon.timezone,
      isOpenNow: salon.isOpenNow,
      slotStepMin: salon.slotStepMin,
      bufferMin: salon.bufferMin,
      minLeadMin: salon.minLeadMin,
    },
    staff: staffInput,
    salonHours: hoursInput,
    staffHours: staffHoursInput,
    appointments: appointmentInput,
    blocks: blockInput,
    durationMin,
    localDate,
    now: new Date(),
  })

  return NextResponse.json({ day }, { headers: { 'cache-control': 'no-store' } })
}
