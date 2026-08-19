'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { and, eq, gt, gte, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  appointmentItems,
  appointments,
  blocks,
  salonHours,
  salons,
  services,
  staff,
  staffHours,
  user,
  type AppointmentStatus,
  type Salon,
} from '@/lib/db/schema'
import { requireUserAction } from '@/lib/auth/guards'
import { assertTransition } from '@/lib/actions/status'
import { CUSTOMER_CANCEL_LEAD_MIN } from '@/lib/availability/constants'
import {
  isChairFreeFor,
  planWalkIn,
  PLACEMENT_HORIZON_MIN,
  resolveOpenWindow,
  type OpenWindow,
  type PlacementAppointment,
  type WalkInPlacement,
} from '@/lib/availability/placement'
import type { BlockInput, StaffHoursInput } from '@/lib/availability/types'
import { notifyAppointment } from '@/lib/notifications/create'
import {
  fail,
  failWith,
  isExclusionViolation,
  ok,
  toActionError,
  type ActionResult,
} from '@/lib/utils/errors'
import { addMinutes, MINUTE_MS } from '@/lib/utils/time'
import {
  cancelBookingSchema,
  createBookingSchema,
  joinWalkInQueueSchema,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  type CreateBookingInput,
  type JoinWalkInQueueInput,
} from '@/lib/validation/booking'

/**
 * The booking transaction — blueprint §6.5. The most load-bearing code in the
 * product, so the invariants are worth stating up front:
 *
 *  1. Price and duration are NEVER read from the client. The payload carries
 *     service ids; everything else is recomputed from the `services` rows.
 *  2. The `appointments_no_overlap` EXCLUDE constraint is the only thing that
 *     actually prevents double-booking. The app-level "is this chair free?"
 *     check below exists so the loser of a race gets a sentence instead of a
 *     stack trace — it is not the mechanism.
 *  3. `23P01` (exclusion_violation) is EXPECTED TRAFFIC. It means two people
 *     reached for the same chair and Postgres picked one. It must never reach
 *     the user as a 500.
 *  4. A `pg_advisory_xact_lock` per salon per local date serialises serial-number
 *     assignment without locking the table. `unique(salonId, localDate, serial)`
 *     is the backstop if the lock is ever bypassed.
 */

/**
 * Next 16 wants a cacheLife profile alongside the tag. Nothing is cached under
 * `salon:*` yet — the reads are direct Drizzle queries — but the call stays
 * because the moment one of them becomes a `use cache` entry, the owner tapping
 * Done has to invalidate it (blueprint §11.6).
 */
const MAX_PROFILE = 'max'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

type HoursRow = { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }

type PricedService = {
  id: string
  name: string
  priceMinorSnapshot: number
  durationMinSnapshot: number
}

/* ══════════════════════════════════════════════════════════════════════════
   createBooking — blueprint §6.5, step for step
   ══════════════════════════════════════════════════════════════════════════ */

export async function createBooking(
  input: CreateBookingInput,
): Promise<ActionResult<{ appointmentId: string; serial: number }>> {
  try {
    // 1 — the user comes from the SESSION. A customerId in the payload would be
    //     a string somebody typed, and is never evidence of anything.
    const sessionUser = await requireUserAction()

    // 2 — Zod parse.
    const parsed = createBookingSchema.safeParse(input)
    if (!parsed.success) return failWith('VALIDATION')
    const { salonId, serviceIds, startsAt, notes } = parsed.data

    const now = new Date()

    // Rate limit: count this user's appointments created in the last 60 s.
    // A created_at count is enough at this scale — no Redis, no extra service.
    if (await isRateLimited(sessionUser.id, now)) {
      return fail('RATE_LIMITED', 'book.rateLimited')
    }

    // 3 — load salon + services FROM THE DB and recompute duration and price.
    //     ⚠ A client-sent price is a free haircut (blueprint §11.4).
    const salon = await loadSalon(salonId)
    if (!salon) return failWith('NOT_FOUND')

    const priced = await loadPricedServices(salonId, serviceIds)
    if (!priced) return fail('VALIDATION', 'book.needService')

    const { totalMinor, serviceMin } = priceOut(priced)
    const durationMin = serviceMin + salon.bufferMin
    const endsAt = addMinutes(startsAt, durationMin)

    // 4 — the three rejections that have nothing to do with concurrency.
    if (salon.status !== 'active') return fail('NOT_ACTIVE', 'book.notActive')

    if (startsAt.getTime() < now.getTime() + salon.minLeadMin * MINUTE_MS) {
      // The client renders this with { n: salon.minLeadMin }.
      return fail('TOO_LATE', 'book.tooSoon')
    }

    const hours = await loadHours(salonId)
    const window = resolveOpenWindow(hours, startsAt, salon.timezone)
    if (!window || endsAt.getTime() > window.closeMs) {
      return fail('CLOSED', 'book.closed')
    }

    // Salon-local calendar date. Serial numbers reset per salon per day, and a
    // shop open past midnight keeps its 00:30 booking on the day it opened.
    const localDate = window.localDate

    // 5 — one transaction: lock, number, chair, insert, snapshots.
    const placed = await db.transaction(async (tx) => {
      // Serialises serial assignment for THIS salon on THIS day. Two customers
      // booking different salons never wait for each other, and no table is
      // locked. `hashtext` gives the 32-bit key the lock function wants.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${salonId + localDate}))`)

      const serial = await nextSerial(tx, salonId, localDate)

      // App-level "is this chair free?" — for the message, not for correctness.
      // The shift and block checks inside it ARE for correctness, though: the
      // exclusion constraint knows nothing about `blocks` or `staff_hours`.
      const staffId = await leastLoadedEligibleStaff(tx, {
        salonId,
        localDate,
        window,
        timezone: salon.timezone,
        startsAt,
        endsAt,
      })
      if (!staffId) return null

      return insertAppointment(tx, {
        salon,
        staffId,
        serial,
        localDate,
        startsAt,
        endsAt,
        kind: 'booking',
        totalMinor,
        notes: notes?.trim() || null,
        customerId: sessionUser.id,
        priced,
      })
    })

    if (!placed) return failWith('SLOT_TAKEN')

    // 7 — or the customer taps Book and nothing visibly changes.
    revalidatePath('/bookings')
    revalidateTag(`salon:${salonId}`, MAX_PROFILE)

    // A shop with autoConfirm on has just said yes. A shop without it has not,
    // and hears about it when the owner taps Accept (queue.ts) — telling someone
    // their booking is confirmed while it is still `pending` is worse than
    // silence. Non-fatal by construction: the row is already committed.
    if (salon.autoConfirm) {
      await notifyAppointment('confirmed', {
        customerId: sessionUser.id,
        salonId: salon.id,
        salonName: salon.name,
        salonSlug: salon.slug,
        appointmentId: placed.id,
        serial: placed.serial,
      })
    }

    // 8
    return ok({ appointmentId: placed.id, serial: placed.serial })
  } catch (error) {
    // 6 — Postgres 23P01, exclusion_violation. Someone else's INSERT committed
    //     between our free-chair check and ours. This is the database doing its
    //     job, not a crash: the UI refetches the slots and says so in words.
    if (isExclusionViolation(error)) return failWith('SLOT_TAKEN')
    return toActionError(error)
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   joinWalkInQueue — the "Join queue" CTA
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * A walk-in is an appointment with `kind: 'walkin'` and `startsAt` set to the
 * estimated ready time, so it occupies the chair through the same exclusion
 * constraint as everything else. That single decision is what most competitors
 * get wrong: a queue kept in a separate table can always collide with a booking.
 */
export async function joinWalkInQueue(
  input: JoinWalkInQueueInput,
): Promise<ActionResult<{ appointmentId: string; serial: number; startsAt: string }>> {
  try {
    const sessionUser = await requireUserAction()

    const parsed = joinWalkInQueueSchema.safeParse(input)
    if (!parsed.success) return failWith('VALIDATION')
    const { salonId, serviceIds, notes } = parsed.data

    const now = new Date()

    if (await isRateLimited(sessionUser.id, now)) {
      return fail('RATE_LIMITED', 'book.rateLimited')
    }

    const salon = await loadSalon(salonId)
    if (!salon) return failWith('NOT_FOUND')
    if (salon.status !== 'active') return fail('NOT_ACTIVE', 'book.notActive')
    if (!salon.acceptsWalkins || !salon.isOpenNow) return fail('CLOSED', 'book.closed')

    const priced = await loadPricedServices(salonId, serviceIds)
    if (!priced) return fail('VALIDATION', 'book.needService')

    const { totalMinor, serviceMin } = priceOut(priced)
    const durationMin = serviceMin + salon.bufferMin

    const hours = await loadHours(salonId)
    const window = resolveOpenWindow(hours, now, salon.timezone)
    if (!window) return fail('CLOSED', 'book.closed')

    const localDate = window.localDate

    const placed = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${salonId + localDate}))`)

      const serial = await nextSerial(tx, salonId, localDate)

      const spot = await findWalkInSpot(tx, {
        salonId,
        window,
        timezone: salon.timezone,
        durationMin,
        now,
      })
      if (!spot) return null

      const startsAt = new Date(spot.startsAtMs)

      return insertAppointment(tx, {
        salon,
        staffId: spot.staffId,
        serial,
        localDate,
        startsAt,
        endsAt: addMinutes(startsAt, durationMin),
        kind: 'walkin',
        totalMinor,
        notes: notes?.trim() || null,
        customerId: sessionUser.id,
        priced,
      })
    })

    // No chair can fit this visit before closing time. That is a fact about the
    // day, not a slot race — but the UI response is the same: show what is open.
    if (!placed) return failWith('SLOT_TAKEN')

    revalidatePath('/bookings')
    revalidateTag(`salon:${salonId}`, MAX_PROFILE)

    return ok({
      appointmentId: placed.id,
      serial: placed.serial,
      startsAt: placed.startsAt.toISOString(),
    })
  } catch (error) {
    if (isExclusionViolation(error)) return failWith('SLOT_TAKEN')
    return toActionError(error)
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   cancelByCustomer
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * Two things are non-negotiable here: the appointment is matched against the
 * SESSION user (never a client-supplied customerId), and the status write goes
 * through `assertTransition` like every other status write in the app.
 */
export async function cancelByCustomer(appointmentId: string): Promise<ActionResult> {
  try {
    const sessionUser = await requireUserAction()

    const parsed = cancelBookingSchema.safeParse({ appointmentId })
    if (!parsed.success) return failWith('VALIDATION')

    const [row] = await db
      .select({
        id: appointments.id,
        salonId: appointments.salonId,
        status: appointments.status,
        startsAt: appointments.startsAt,
      })
      .from(appointments)
      .where(
        and(
          eq(appointments.id, parsed.data.appointmentId),
          // Not-found and not-yours are deliberately the same answer.
          eq(appointments.customerId, sessionUser.id),
        ),
      )
      .limit(1)

    if (!row) return failWith('NOT_FOUND')

    const now = new Date()

    /*
     * ⚠ LEGALITY FIRST, then lead time. These two checks are not interchangeable
     * and the order used to be wrong.
     *
     * Cancelling a visit that is already completed, already cancelled, or has
     * scissors in it is not a late cancellation — it is a request that makes no
     * sense, and blueprint §6.6 wants the 409-shaped ILLEGAL_TRANSITION for it.
     * With the lead-time check first, every one of those returned TOO_LATE
     * instead ("call the shop"), because a finished appointment always started
     * more than 60 minutes ago. The customer got told to phone a salon about a
     * haircut they had already had.
     *
     * Throws IllegalTransitionError → toActionError → ILLEGAL_TRANSITION.
     */
    assertTransition(row.status, 'cancelled_by_customer', 'customer')

    // The transition is legal; now, is it in time? ≥ 60 minutes before the start
    // time, or the shop has already set aside the chair and the customer should
    // call instead.
    if (row.startsAt.getTime() - now.getTime() < CUSTOMER_CANCEL_LEAD_MIN * MINUTE_MS) {
      return fail('TOO_LATE', 'ticket.cancelTooLate')
    }

    const updated = await db
      .update(appointments)
      .set({
        status: 'cancelled_by_customer',
        cancelReason: 'customer',
        updatedAt: now,
      })
      // Pinning the source status makes this safe against a concurrent Start:
      // the owner's transition wins and this one affects zero rows.
      .where(and(eq(appointments.id, row.id), eq(appointments.status, row.status)))
      .returning({ id: appointments.id })

    if (updated.length === 0) return failWith('CONFLICT')

    revalidatePath('/bookings')
    revalidatePath(`/serial/${row.id}`)
    revalidateTag(`salon:${row.salonId}`, MAX_PROFILE)

    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   Reads and helpers
   ══════════════════════════════════════════════════════════════════════════ */

async function isRateLimited(userId: string, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - RATE_LIMIT_WINDOW_MS)
  const recent = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.customerId, userId), gte(appointments.createdAt, since)))
    .limit(RATE_LIMIT_MAX + 1)
  return recent.length > RATE_LIMIT_MAX
}

async function loadSalon(salonId: string): Promise<Salon | null> {
  const [salon] = await db.select().from(salons).where(eq(salons.id, salonId)).limit(1)
  return salon ?? null
}

async function loadHours(salonId: string): Promise<HoursRow[]> {
  return db
    .select({
      weekday: salonHours.weekday,
      opensAt: salonHours.opensAt,
      closesAt: salonHours.closesAt,
      isClosed: salonHours.isClosed,
    })
    .from(salonHours)
    .where(eq(salonHours.salonId, salonId))
}

/**
 * The one and only source of price and duration. Every id must resolve to an
 * ACTIVE service belonging to THIS salon, or the whole booking is rejected —
 * a hidden service must not be bookable through a stale page.
 */
async function loadPricedServices(
  salonId: string,
  serviceIds: string[],
): Promise<PricedService[] | null> {
  const rows = await db
    .select({
      id: services.id,
      name: services.name,
      priceMinor: services.priceMinor,
      durationMin: services.durationMin,
    })
    .from(services)
    .where(
      and(
        eq(services.salonId, salonId),
        eq(services.isActive, true),
        inArray(services.id, serviceIds),
      ),
    )

  if (rows.length !== serviceIds.length) return null

  // Ordered as the customer picked them, so the ticket reads the way the screen did.
  const byId = new Map(rows.map((row) => [row.id, row]))
  const priced: PricedService[] = []
  for (const id of serviceIds) {
    const row = byId.get(id)
    if (!row) return null
    priced.push({
      id: row.id,
      name: row.name,
      priceMinorSnapshot: row.priceMinor,
      durationMinSnapshot: row.durationMin,
    })
  }
  return priced
}

function priceOut(priced: PricedService[]): { totalMinor: number; serviceMin: number } {
  return {
    totalMinor: priced.reduce((sum, s) => sum + s.priceMinorSnapshot, 0),
    serviceMin: priced.reduce((sum, s) => sum + s.durationMinSnapshot, 0),
  }
}

/**
 * The chair-level overrides the EXCLUDE constraint knows nothing about.
 *
 * ⚠ `blocks` are not appointments, so `appointments_no_overlap` will happily let
 * a booking land in the middle of the owner's declared lunch break. These two
 * loaders are the only defence, which is why they are read inside the same
 * transaction as the insert.
 */
async function loadStaffHours(tx: Tx, salonId: string): Promise<StaffHoursInput[]> {
  return tx
    .select({
      staffId: staffHours.staffId,
      weekday: staffHours.weekday,
      startsAt: staffHours.startsAt,
      endsAt: staffHours.endsAt,
    })
    .from(staffHours)
    .innerJoin(staff, eq(staff.id, staffHours.staffId))
    .where(eq(staff.salonId, salonId))
}

async function loadBlocks(
  tx: Tx,
  salonId: string,
  from: Date,
  to: Date,
): Promise<BlockInput[]> {
  return tx
    .select({
      staffId: blocks.staffId,
      startsAt: blocks.startsAt,
      endsAt: blocks.endsAt,
    })
    .from(blocks)
    .where(and(eq(blocks.salonId, salonId), gt(blocks.endsAt, from), lt(blocks.startsAt, to)))
}

/** `COALESCE(MAX(serial),0)+1`, under the advisory lock taken by the caller. */
async function nextSerial(tx: Tx, salonId: string, localDate: string): Promise<number> {
  const result = await tx.execute<{ next: number }>(sql`
    SELECT COALESCE(MAX(serial), 0) + 1 AS next
      FROM appointments
     WHERE salon_id = ${salonId}::uuid
       AND local_date = ${localDate}::date
  `)
  return Number(result.rows[0]?.next ?? 1)
}

/**
 * The least-loaded chair that is free for the whole window.
 *
 * The customer picks a time and the server picks the chair (blueprint §6.2).
 * "Least loaded" is measured in booked minutes on that local date, so a busy
 * barber does not get every new booking just because they sort first.
 *
 * `tstzrange(...) &&` is the same predicate as the EXCLUDE constraint, which is
 * deliberate: this check should agree with the database in every case except a
 * genuine race, and in that case the database wins.
 *
 * ⚠ The SQL cannot answer the other two questions, so it does not try. `blocks`
 * are not in the constraint at all, and `staff_hours` are salon-LOCAL wall clock
 * that would need a timezone round-trip in SQL to compare against a
 * `timestamptz`. Both are settled in `isChairFreeFor`, which is pure and tested.
 * That is why the query no longer takes `LIMIT 1`: the cheapest chair by load
 * may be the one that has gone home, and we need the next one down.
 */
async function leastLoadedEligibleStaff(
  tx: Tx,
  args: {
    salonId: string
    localDate: string
    window: OpenWindow
    timezone: string
    startsAt: Date
    endsAt: Date
  },
): Promise<string | null> {
  const { salonId, localDate, window, timezone, startsAt, endsAt } = args

  const result = await tx.execute<{ id: string }>(sql`
    SELECT st.id::text AS id,
           COALESCE((
             SELECT SUM(EXTRACT(EPOCH FROM (a.ends_at - a.starts_at)) / 60)
               FROM appointments a
              WHERE a.staff_id = st.id
                AND a.local_date = ${localDate}::date
                AND a.status IN ('pending', 'confirmed', 'in_progress')
           ), 0) AS load_min
      FROM staff st
     WHERE st.salon_id = ${salonId}::uuid
       AND st.is_active
       AND NOT EXISTS (
         SELECT 1
           FROM appointments a
          WHERE a.staff_id = st.id
            AND a.status IN ('pending', 'confirmed', 'in_progress')
            AND tstzrange(a.starts_at, a.ends_at)
                && tstzrange(${startsAt}::timestamptz, ${endsAt}::timestamptz)
       )
     ORDER BY load_min ASC, st.sort_order ASC, st.id ASC
  `)
  if (result.rows.length === 0) return null

  const [chairHours, blocked] = await Promise.all([
    loadStaffHours(tx, salonId),
    loadBlocks(tx, salonId, startsAt, endsAt),
  ])

  const startMs = startsAt.getTime()
  const endMs = endsAt.getTime()

  for (const row of result.rows) {
    const free = isChairFreeFor({
      staffId: row.id,
      startMs,
      endMs,
      window,
      staffHours: chairHours,
      blocks: blocked,
      timezone,
    })
    if (free) return row.id
  }
  return null
}

/**
 * Where a walk-in actually fits: the earliest chair-and-time that can hold the
 * whole visit before closing.
 *
 * This used to be a second, simpler placement routine that knew about closing
 * time but not about blocks or shifts, while the owner's sheet had a third one
 * that knew about neither. Both now go through `planWalkIn`, so the customer
 * tapping "Join queue" and the owner writing a name on the sheet cannot end up
 * with different ideas about which chairs exist.
 */
async function findWalkInSpot(
  tx: Tx,
  args: {
    salonId: string
    window: OpenWindow
    timezone: string
    durationMin: number
    now: Date
  },
): Promise<WalkInPlacement | null> {
  const { salonId, window, timezone, durationMin, now } = args

  const chairs = await tx
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.salonId, salonId), eq(staff.isActive, true)))
    .orderBy(staff.sortOrder, staff.id)
  if (chairs.length === 0) return null

  // Nothing past the earlier of closing time and the placement horizon can
  // matter, so nothing past it is loaded.
  const horizonEnd = new Date(
    Math.min(window.closeMs, now.getTime() + PLACEMENT_HORIZON_MIN * MINUTE_MS),
  )
  /*
   * ⚠ The lookback is NOT `now`. A cut booked 11:00–11:30 that was actually
   * started at 11:55 has an `ends_at` in the past and scissors still in it;
   * `planWalkIn` extends it to `startedAt + expectedMin`, but only for rows it
   * can see. `ends_at > now` would hide exactly the chairs to stay away from.
   */
  const busyLookback = new Date(now.getTime() - PLACEMENT_HORIZON_MIN * MINUTE_MS)

  const [occupying, blocked, chairHours] = await Promise.all([
    tx
      .select({
        staffId: appointments.staffId,
        status: appointments.status,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        startedAt: appointments.startedAt,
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
          gt(appointments.endsAt, busyLookback),
          lt(appointments.startsAt, horizonEnd),
        ),
      ),
    loadBlocks(tx, salonId, now, horizonEnd),
    loadStaffHours(tx, salonId),
  ])

  const placementRows: PlacementAppointment[] = occupying

  return planWalkIn({
    staff: chairs,
    appointments: placementRows,
    blocks: blocked,
    staffHours: chairHours,
    window,
    timezone,
    durationMin,
    nowMs: now.getTime(),
  })
}

type InsertArgs = {
  salon: Salon
  staffId: string
  serial: number
  localDate: string
  startsAt: Date
  endsAt: Date
  kind: 'booking' | 'walkin'
  totalMinor: number
  notes: string | null
  customerId: string
  priced: PricedService[]
}

/**
 * The insert, plus the item SNAPSHOTS. The snapshots are why a price edit next
 * month never rewrites what this customer was quoted today (blueprint §4.2).
 * `customerName` / `customerPhone` are snapshots for the same reason and one
 * more: they survive the account being deleted, and the shop still has to be
 * able to call whoever is sitting in the chair.
 */
async function insertAppointment(
  tx: Tx,
  args: InsertArgs,
): Promise<{ id: string; serial: number; startsAt: Date }> {
  const [profile] = await tx
    .select({ name: user.name, phone: user.phone })
    .from(user)
    .where(eq(user.id, args.customerId))
    .limit(1)

  const status: AppointmentStatus = args.salon.autoConfirm ? 'confirmed' : 'pending'

  const [row] = await tx
    .insert(appointments)
    .values({
      salonId: args.salon.id,
      staffId: args.staffId,
      customerId: args.customerId,
      customerName: profile?.name ?? '',
      customerPhone: profile?.phone ?? null,
      kind: args.kind,
      status,
      startsAt: args.startsAt,
      endsAt: args.endsAt,
      localDate: args.localDate,
      serial: args.serial,
      totalMinor: args.totalMinor,
      notes: args.notes,
    })
    .returning({ id: appointments.id, serial: appointments.serial })

  await tx.insert(appointmentItems).values(
    args.priced.map((service) => ({
      appointmentId: row.id,
      serviceId: service.id,
      nameSnapshot: service.name,
      priceMinorSnapshot: service.priceMinorSnapshot,
      durationMinSnapshot: service.durationMinSnapshot,
    })),
  )

  return { id: row.id, serial: row.serial, startsAt: args.startsAt }
}
