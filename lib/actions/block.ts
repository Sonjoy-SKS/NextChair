'use server'

import { revalidatePath } from 'next/cache'
import { and, count, eq, gt, inArray, lt } from 'drizzle-orm'
import { requireSalonOwner } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { appointments, blocks, OCCUPYING_STATUSES, staff } from '@/lib/db/schema'
import { fail, failWith, ok, toActionError, type ActionResult } from '@/lib/utils/errors'
import { instantFromLocal, localDateFor, timeToMinutes } from '@/lib/utils/time'
import { fieldErrors } from '@/lib/validation/salon'
import { createBlockSchema, deleteBlockSchema } from '@/lib/validation/block'

/**
 * Declaring time the shop is not open for business: lunch, Jumma, leave, a dead
 * trimmer. The slot engine has honoured `blocks` since day one
 * (`lib/availability/slots.ts` subtracts them per chair); until this file there
 * was simply no way for an owner to write one.
 *
 * ⚠ SECURITY, the same trap as services and staff: `requireSalonOwner(salonId)`
 * proves the SALON, never the `staffId` or the `blockId`. Every read and write
 * below is additionally scoped by `salon_id`, and 0 rows affected is a 403.
 *
 * ⚠ TIME. The owner types a wall clock on a salon-local date. The conversion to
 * the two `timestamptz` columns happens here and only here, through
 * `salon.timezone` — the client never sends an instant, because a shop phone
 * with a wrong clock would otherwise book its lunch break in another hour.
 */

/** Wall-clock minutes for a block, mirroring `windowMinutes` in the slot engine. */
function blockMinutes(input: {
  allDay: boolean
  startsAt: string
  endsAt: string
}): { start: number; end: number } {
  if (input.allDay) return { start: 0, end: 1440 }

  const start = timeToMinutes(input.startsAt)
  let end = timeToMinutes(input.endsAt)
  // A shop that runs past midnight can block 23:00 → 01:00. That belongs to the
  // same local date, so the end rolls forward — `instantFromLocal` understands
  // minutes greater than 1440.
  if (end <= start) end += 1440
  return { start, end }
}

export async function createBlock(
  input: unknown,
): Promise<ActionResult<{ blockId: string; conflicts: number }>> {
  try {
    const parsed = createBlockSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    // Yesterday's lunch break helps nobody and would quietly rewrite history for
    // the availability engine on a back-dated calendar read.
    const today = localDateFor(new Date(), salon.timezone)
    if (data.localDate < today) {
      return fail('VALIDATION', 'blk.badDate', { localDate: 'blk.badDate' })
    }

    // A staffId from the client is just a string. Prove it is one of ours.
    if (data.staffId !== null) {
      const [chair] = await db
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.id, data.staffId), eq(staff.salonId, salon.id)))
        .limit(1)
      if (!chair) return fail('NOT_FOUND', 'blk.badStaff', { staffId: 'blk.badStaff' })
    }

    const { start, end } = blockMinutes(data)
    const startsAt = instantFromLocal(data.localDate, start, salon.timezone)
    const endsAt = instantFromLocal(data.localDate, end, salon.timezone)

    // Count what is already sitting in that window. The block is still written —
    // an owner who says "I am at lunch" is stating a fact, not asking permission
    // — but they are told, because those bookings stay on the board and somebody
    // has to move them.
    const [clash] = await db
      .select({ n: count() })
      .from(appointments)
      .where(
        and(
          eq(appointments.salonId, salon.id),
          ...(data.staffId !== null ? [eq(appointments.staffId, data.staffId)] : []),
          inArray(appointments.status, [...OCCUPYING_STATUSES]),
          // Half-open overlap: [a, b) intersects [c, d) iff a < d and b > c.
          lt(appointments.startsAt, endsAt),
          gt(appointments.endsAt, startsAt),
        ),
      )

    const [row] = await db
      .insert(blocks)
      .values({
        salonId: salon.id,
        staffId: data.staffId,
        startsAt,
        endsAt,
        reason: data.reason === 'other' ? data.note : data.reason,
      })
      .returning({ id: blocks.id })

    revalidatePath('/dashboard/hours')
    revalidatePath('/dashboard/calendar')
    revalidatePath('/dashboard/today')
    revalidatePath(`/salon/${salon.slug}`)

    return ok({ blockId: row.id, conflicts: clash?.n ?? 0 })
  } catch (error) {
    return toActionError(error)
  }
}

export async function deleteBlock(input: unknown): Promise<ActionResult> {
  try {
    const parsed = deleteBlockSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    // A hard delete is correct here and only here: a block is a statement about
    // the future, it is never referenced by an appointment, and there is no
    // history to corrupt (unlike `service` and `staff`, which are soft-deleted).
    const removed = await db
      .delete(blocks)
      .where(and(eq(blocks.id, data.blockId), eq(blocks.salonId, salon.id)))
      .returning({ id: blocks.id })

    if (removed.length === 0) return failWith('FORBIDDEN')

    revalidatePath('/dashboard/hours')
    revalidatePath('/dashboard/calendar')
    revalidatePath('/dashboard/today')
    revalidatePath(`/salon/${salon.slug}`)

    return ok()
  } catch (error) {
    return toActionError(error)
  }
}
