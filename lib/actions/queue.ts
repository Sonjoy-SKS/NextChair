'use server'

/**
 * The queue actions — the two taps the whole product depends on, plus the four
 * that keep the board honest.
 *
 * Three rules hold everywhere in this file, without exception:
 *
 *  1. Every action begins with `await requireSalonOwner(salonId)`, and then
 *     ALSO checks `appointment.salonId === salon.id`. Ownership of a salon is
 *     not ownership of an appointment: an owner who passes their own salonId
 *     with somebody else's appointmentId must get a 404, not a mutation.
 *  2. Every status write goes through `assertTransition(from, to, 'salon')`.
 *     There are no ad-hoc status updates here. An illegal transition is a
 *     409-shaped `ILLEGAL_TRANSITION` result, never a silent no-op.
 *  3. Expected failures are returned, never thrown, and `revalidatePath` runs
 *     after every success — otherwise the owner taps Done and nothing on the
 *     screen changes, which is the same as the product not working.
 */

import { revalidatePath, updateTag } from 'next/cache'
import { and, eq, gt, gte, inArray, isNull, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { assertTransition } from '@/lib/actions/status'
import { requireSalonOwner } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  appointmentItems,
  appointments,
  blocks,
  salonHours,
  services,
  staff,
  staffHours,
} from '@/lib/db/schema'
import type { AppointmentStatus } from '@/lib/db/schema'
import {
  planWalkIn,
  PLACEMENT_HORIZON_MIN,
  resolveOpenWindow,
} from '@/lib/availability/placement'
import type { BlockInput, HoursInput, StaffHoursInput } from '@/lib/availability/types'
import { notifyAppointment, type AppointmentNotice } from '@/lib/notifications/create'
import {
  fail,
  failWith,
  ok,
  toActionError,
  type ActionResult,
} from '@/lib/utils/errors'
import { MINUTE_MS } from '@/lib/utils/time'

/* ═══════════════════════════════════════════════════════════════════════
   Shared
   ═══════════════════════════════════════════════════════════════════════ */

const targetSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
})

export type QueueTarget = z.infer<typeof targetSchema>

/** What every queue action gives back: enough to toast a serial number. */
export type QueueResult = ActionResult<{ serial: number }>

function revalidateBoard(salonId: string): void {
  // The owner's own screens are server-rendered, so they need the cache busted.
  revalidatePath('/dashboard/today')
  revalidatePath('/dashboard/calendar')
  // The customer's live ticket and the wait board are polled, not cached — the
  // tag is for whatever the salon page caches (blueprint §6.5 step 7).
  // `updateTag`, not `revalidateTag`: this runs inside a Server Action, and the
  // owner has to read their own write on the very next render, not eventually.
  updateTag(`salon:${salonId}`)
}

type ApptPatch = {
  startedAt?: Date
  completedAt?: Date
  cancelReason?: string
}

/**
 * Load-check-assert-write, with the write conditioned on the status we read.
 *
 * That `eq(status, from)` in the WHERE is the whole concurrency story: two taps
 * of DONE from a flaky phone race, the first commits, and the second updates
 * zero rows and comes back as a conflict instead of writing `completedAt`
 * twice.
 */
async function transition(
  raw: QueueTarget,
  to: AppointmentStatus,
  patch: (now: Date) => ApptPatch = () => ({}),
  notice: AppointmentNotice | null = null,
): Promise<QueueResult> {
  try {
    const parsed = targetSchema.safeParse(raw)
    if (!parsed.success) return failWith('VALIDATION')
    const { salonId, appointmentId } = parsed.data

    const salon = await requireSalonOwner(salonId)

    const [appt] = await db
      .select({
        id: appointments.id,
        salonId: appointments.salonId,
        status: appointments.status,
        serial: appointments.serial,
        customerId: appointments.customerId,
      })
      .from(appointments)
      .where(eq(appointments.id, appointmentId))
      .limit(1)

    // ⚠ Owning the salon is not owning the appointment. Without this line an
    // owner could pass their own salonId with a stranger's appointmentId and
    // walk straight through `requireSalonOwner`.
    if (!appt || appt.salonId !== salon.id) return failWith('NOT_FOUND')

    // Throws IllegalTransitionError → toActionError → ILLEGAL_TRANSITION.
    assertTransition(appt.status, to, 'salon')

    const now = new Date()
    const updated = await db
      .update(appointments)
      .set({ status: to, updatedAt: now, ...patch(now) })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.status, appt.status)))
      .returning({ serial: appointments.serial })

    if (updated.length === 0) return failWith('CONFLICT')

    revalidateBoard(salon.id)

    /*
     * The customer hears about it. AFTER the write, never inside it: a booking
     * that rolled back because a notification insert failed would be the tail
     * wagging the dog. `notifyAppointment` swallows its own failures for the
     * same reason, and returns immediately for a walk-in the owner typed in by
     * name — there is no account behind those, so there is nobody to tell.
     */
    if (notice) {
      await notifyAppointment(notice, {
        customerId: appt.customerId,
        salonId: salon.id,
        salonName: salon.name,
        salonSlug: salon.slug,
        appointmentId: appt.id,
        serial: updated[0].serial,
      })
    }

    return ok({ serial: updated[0].serial })
  } catch (error) {
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   The two taps
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * `startedAt` and `completedAt` are the ACTUALS. They are the only reason this
 * app will ever be able to replace the owner's declared durations with measured
 * ones (blueprint "where this goes next"), so they are always written — never
 * left for a later screen to fill in.
 */
export async function startService(input: QueueTarget): Promise<QueueResult> {
  // The one notification that has to arrive on time: the chair is yours now.
  return transition(input, 'in_progress', (now) => ({ startedAt: now }), 'yourTurn')
}

export async function completeService(input: QueueTarget): Promise<QueueResult> {
  return transition(input, 'completed', (now) => ({ completedAt: now }))
}

export async function markNoShow(input: QueueTarget): Promise<QueueResult> {
  return transition(input, 'no_show')
}

/* ═══════════════════════════════════════════════════════════════════════
   The four that keep the board honest
   ═══════════════════════════════════════════════════════════════════════ */

const cancelSchema = targetSchema.extend({
  reason: z.string().trim().max(200).optional(),
})

export async function cancelBySalon(
  input: z.infer<typeof cancelSchema>,
): Promise<QueueResult> {
  const parsed = cancelSchema.safeParse(input)
  if (!parsed.success) return failWith('VALIDATION')
  const { reason, ...target } = parsed.data
  return transition(
    target,
    'cancelled_by_salon',
    () => ({
      cancelReason: reason && reason.length > 0 ? reason : 'cancelled_by_salon',
    }),
    'cancelledBySalon',
  )
}

export async function acceptBooking(input: QueueTarget): Promise<QueueResult> {
  return transition(input, 'confirmed', () => ({}), 'confirmed')
}

export async function rejectBooking(input: QueueTarget): Promise<QueueResult> {
  // Same status as a cancellation, different sentence: "we never took it" is not
  // "we took it and changed our mind", and the customer can tell the difference.
  return transition(
    input,
    'cancelled_by_salon',
    () => ({ cancelReason: 'rejected' }),
    'rejected',
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Walk-ins
   ═══════════════════════════════════════════════════════════════════════ */

const walkInSchema = z.object({
  customerName: z.string().trim().min(1).max(80),
  customerPhone: z.string().trim().max(20).optional(),
  serviceIds: z.array(z.uuid()).min(1).max(8),
})

export type WalkInInput = z.infer<typeof walkInSchema>

/** A `created_at` count check is enough at this scale — no Redis (build order §4.7). */
const WALKIN_RATE_WINDOW_MS = 60_000
const WALKIN_RATE_LIMIT = 12

/**
 * A walk-in is an appointment. That is the entire trick.
 *
 * It is inserted with `kind: 'walkin'`, `status: 'confirmed'`, `startsAt` = the
 * chair's estimated `readyAt` and `endsAt` = that plus the work — so it occupies
 * the chair through the SAME `appointments_no_overlap` EXCLUDE constraint as
 * every online booking. An online booking therefore cannot be laid on top of it,
 * and the guarantee comes from the database rather than from two code paths
 * agreeing with each other. Most competitors keep the walk-in queue in a
 * separate list, which is exactly how a walk-in gets a booking dropped on their
 * head at 4:15.
 */
export async function addWalkIn(
  salonId: string,
  input: WalkInInput,
): Promise<ActionResult<{ appointmentId: string; serial: number }>> {
  try {
    if (typeof salonId !== 'string' || !z.uuid().safeParse(salonId).success) {
      return failWith('VALIDATION')
    }
    const salon = await requireSalonOwner(salonId)

    const parsed = walkInSchema.safeParse(input)
    if (!parsed.success) {
      return fail('VALIDATION', 'owner.walkinPickService')
    }
    const { customerName, customerPhone, serviceIds } = parsed.data

    if (!salon.acceptsWalkins) return fail('CONFLICT', 'owner.walkinsOff')

    const now = new Date()

    /*
     * ⚠ Scoped to the rows THIS action creates, and nothing else.
     *
     * It used to count every appointment for the salon in the last minute, so a
     * burst of online bookings — a busy Friday, or one customer refreshing —
     * locked the owner out of their own walk-in sheet with a RATE_LIMITED they
     * could do nothing about. The limit exists to stop this endpoint being
     * hammered, so it counts this endpoint's own output: `kind = 'walkin'` with
     * no `customer_id`, which is exactly what an owner-typed walk-in looks like.
     * A customer's `joinWalkInQueue` row carries their id and is rate-limited
     * per user in booking.ts.
     */
    const [recent] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.salonId, salon.id),
          eq(appointments.kind, 'walkin'),
          isNull(appointments.customerId),
          gte(appointments.createdAt, new Date(now.getTime() - WALKIN_RATE_WINDOW_MS)),
        ),
      )
    if ((recent?.n ?? 0) >= WALKIN_RATE_LIMIT) return failWith('RATE_LIMITED')

    /*
     * ⚠ Price and duration are recomputed from the database, and the names,
     * prices and durations are SNAPSHOT onto the items. A client-sent price is
     * a free haircut, and a later price edit must not rewrite this visit's
     * record (blueprint §11.4, §11.6).
     */
    const uniqueIds = [...new Set(serviceIds)]
    const chosen = await db
      .select({
        id: services.id,
        name: services.name,
        priceMinor: services.priceMinor,
        durationMin: services.durationMin,
      })
      .from(services)
      .where(
        and(
          eq(services.salonId, salon.id),
          eq(services.isActive, true),
          inArray(services.id, uniqueIds),
        ),
      )

    if (chosen.length !== uniqueIds.length) return fail('VALIDATION', 'owner.walkinPickService')

    const workMin = chosen.reduce((total, s) => total + s.durationMin, 0)
    const totalMinor = chosen.reduce((total, s) => total + s.priceMinor, 0)
    // Same arithmetic as a booking (§6.2): the shop's cleanup buffer is part of
    // how long the chair is held, but never part of an item's duration snapshot.
    const holdMin = workMin + salon.bufferMin

    /*
     * ⚠ CLOSING TIME. This action used to place a walk-in anywhere inside a flat
     * 12-hour horizon and never load `salon_hours` at all, so a 19:30 arrival at
     * a shop that shuts at 20:00 was cheerfully booked for 21:15 — a serial
     * number for a chair that would not exist. The customer path has always
     * bounded by `window.closeMs`; this one now resolves the same window.
     *
     * No open window means the shop is shut, and the answer is the same one
     * `joinWalkInQueue` gives: CLOSED. An owner who works past their posted
     * hours should move the hours, because everything else — the wait board,
     * the slot grid, no-show sweeps — reads them too.
     */
    const hours = await loadSalonHours(salon.id)
    const window = resolveOpenWindow(hours, now, salon.timezone)
    if (!window) return fail('CLOSED', 'book.closed')

    const created = await db.transaction(async (tx) => {
      const activeChairs = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true)))
        .orderBy(staff.sortOrder, staff.createdAt)

      if (activeChairs.length === 0) return 'NO_CHAIRS' as const

      // Nothing beyond the earlier of closing time and the placement horizon can
      // change the answer, so nothing beyond it is loaded.
      const placementEnd = Math.min(
        window.closeMs,
        now.getTime() + PLACEMENT_HORIZON_MIN * MINUTE_MS,
      )
      const windowEnd = new Date(placementEnd)
      /*
       * ⚠ The lookback is NOT `now`. A cut booked 11:00–11:30 that was actually
       * started at 11:55 has an `ends_at` in the past and scissors still in it;
       * `planWalkIn` extends it to `startedAt + expectedMin`, but only for rows
       * it can see. Filtering on `ends_at > now` would hide exactly the chairs a
       * walk-in must not be sent to.
       */
      const busyLookback = new Date(now.getTime() - PLACEMENT_HORIZON_MIN * MINUTE_MS)

      const occupying = await tx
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
            eq(appointments.salonId, salon.id),
            inArray(appointments.status, ['pending', 'confirmed', 'in_progress']),
            gte(appointments.endsAt, busyLookback),
            lt(appointments.startsAt, windowEnd),
          ),
        )

      // ⚠ `blocks` and `staff_hours` are loaded HERE and nowhere else in this
      // action: the EXCLUDE constraint does not know about either, so if the
      // placement ignores them nothing downstream will catch it. A block only
      // matters if it is still running, so `now` is the right lower bound here.
      const [blocked, chairHours] = await Promise.all([
        loadBlocks(tx, salon.id, now, windowEnd),
        loadStaffHours(tx, salon.id),
      ])

      const placement = planWalkIn({
        staff: activeChairs,
        appointments: occupying,
        blocks: blocked,
        staffHours: chairHours,
        window,
        timezone: salon.timezone,
        durationMin: holdMin,
        nowMs: now.getTime(),
      })
      if (!placement) return 'FULL' as const

      const startsAt = new Date(placement.startsAtMs)
      const endsAt = new Date(placement.startsAtMs + holdMin * MINUTE_MS)
      // The day the shop OPENED, not the calendar date of `startsAt` — a shop
      // running 18:00–01:00 keeps its 00:30 walk-in on the same serial run as
      // the 19:00 one. This is the same rule `createBooking` follows.
      const localDate = window.localDate

      /*
       * Serial numbers are per salon per salon-local day. The advisory lock
       * serialises only this salon's day — not the table — for the length of
       * the transaction, so two walk-ins added in the same second cannot read
       * the same MAX(serial). `unique(salonId, localDate, serial)` is the
       * backstop if this ever fails (blueprint §6.5).
       */
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${salon.id + localDate}))`)

      const serialRows = await tx.execute<{ next: number }>(sql`
        SELECT COALESCE(MAX(serial), 0) + 1 AS next
          FROM appointments
         WHERE salon_id = ${salon.id}::uuid
           AND local_date = ${localDate}::date
      `)
      const serial = Number(serialRows.rows[0]?.next ?? 1)

      const [row] = await tx
        .insert(appointments)
        .values({
          salonId: salon.id,
          staffId: placement.staffId,
          customerId: null,
          customerName,
          customerPhone: customerPhone && customerPhone.length > 0 ? customerPhone : null,
          kind: 'walkin',
          status: 'confirmed',
          startsAt,
          endsAt,
          localDate,
          serial,
          totalMinor,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: appointments.id, serial: appointments.serial })

      await tx.insert(appointmentItems).values(
        chosen.map((s) => ({
          appointmentId: row.id,
          serviceId: s.id,
          nameSnapshot: s.name,
          priceMinorSnapshot: s.priceMinor,
          durationMinSnapshot: s.durationMin,
        })),
      )

      return { appointmentId: row.id, serial: row.serial }
    })

    if (created === 'NO_CHAIRS') return fail('INCOMPLETE', 'owner.noChairs')
    if (created === 'FULL') return fail('CONFLICT', 'err.conflict')

    revalidateBoard(salon.id)
    return ok(created)
  } catch (error) {
    // `23P01` is expected traffic here, not a crash: the estimate and the
    // database disagreed about a gap and the database won. toActionError turns
    // it into SLOT_TAKEN (blueprint §11.5).
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   Loaders for the placement engine
   ═══════════════════════════════════════════════════════════════════════ */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function loadSalonHours(salonId: string): Promise<HoursInput[]> {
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
