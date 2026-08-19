'use server'

import { revalidatePath } from 'next/cache'
import { and, count, eq, inArray, max } from 'drizzle-orm'
import { requireSalonOwner } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { appointments, OCCUPYING_STATUSES, staff } from '@/lib/db/schema'
import { fail, failWith, ok, toActionError, type ActionResult } from '@/lib/utils/errors'
import { localDateFor } from '@/lib/utils/time'
import { fieldErrors } from '@/lib/validation/salon'
import {
  createStaffSchema,
  renameStaffSchema,
  setStaffActiveSchema,
} from '@/lib/validation/staff'

/**
 * A staff row IS a chair.
 *
 * ⚠ SECURITY, same trap as services: `requireSalonOwner(input.salonId)` proves
 * the salon, not the `staffId`. Every write is scoped
 * `WHERE id = $staffId AND salon_id = $salon.id`, and 0 rows updated is a 403.
 */

export async function createStaff(input: unknown): Promise<ActionResult<{ staffId: string }>> {
  try {
    const parsed = createStaffSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    const [last] = await db
      .select({ sortOrder: max(staff.sortOrder) })
      .from(staff)
      .where(eq(staff.salonId, salon.id))

    const [row] = await db
      .insert(staff)
      .values({
        salonId: salon.id,
        name: data.name,
        isActive: true,
        sortOrder: (last?.sortOrder ?? -1) + 1,
      })
      .returning({ id: staff.id })

    revalidatePath('/dashboard/staff')
    revalidatePath('/dashboard', 'layout')
    return ok({ staffId: row.id })
  } catch (error) {
    return toActionError(error)
  }
}

export async function renameStaff(input: unknown): Promise<ActionResult> {
  try {
    const parsed = renameStaffSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    const updated = await db
      .update(staff)
      .set({ name: data.name })
      .where(and(eq(staff.id, data.staffId), eq(staff.salonId, salon.id)))
      .returning({ id: staff.id })

    if (updated.length === 0) return failWith('FORBIDDEN')

    revalidatePath('/dashboard/staff')
    revalidatePath('/dashboard', 'layout')
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * Soft delete only — appointments reference the chair with `onDelete: 'restrict'`,
 * and a removed chair still has to explain who cut whose hair last Tuesday.
 *
 * Turning a chair off while somebody is sitting in it (or booked into it later
 * today) would strand that appointment: the board would stop showing the chair
 * but the row would still hold its slot in the exclusion constraint. So a chair
 * with occupying work today refuses, and says what to do about it.
 */
export async function setStaffActive(input: unknown): Promise<ActionResult> {
  try {
    const parsed = setStaffActiveSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    if (!data.isActive) {
      const today = localDateFor(new Date(), salon.timezone)
      const [busy] = await db
        .select({ n: count() })
        .from(appointments)
        .where(
          and(
            // salonId here too, so a foreign staffId can never match a row.
            eq(appointments.salonId, salon.id),
            eq(appointments.staffId, data.staffId),
            eq(appointments.localDate, today),
            inArray(appointments.status, [...OCCUPYING_STATUSES]),
          ),
        )

      if ((busy?.n ?? 0) > 0) return fail('CONFLICT', 'staff.hasWork')
    }

    const updated = await db
      .update(staff)
      .set({ isActive: data.isActive })
      .where(and(eq(staff.id, data.staffId), eq(staff.salonId, salon.id)))
      .returning({ id: staff.id })

    if (updated.length === 0) return failWith('FORBIDDEN')

    revalidatePath('/dashboard/staff')
    revalidatePath('/dashboard', 'layout')
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}
