'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, max } from 'drizzle-orm'
import { requireSalonOwner } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { services } from '@/lib/db/schema'
import { fail, failWith, ok, toActionError, type ActionResult } from '@/lib/utils/errors'
import { fieldErrors } from '@/lib/validation/salon'
import {
  createServiceSchema,
  setServiceActiveSchema,
  updateServiceSchema,
} from '@/lib/validation/service'

/**
 * ⚠ SECURITY — the nested-resource trap.
 *
 * `requireSalonOwner(input.salonId)` proves the SALON is yours. It says nothing
 * about the `serviceId` in the same request: an owner can send their own
 * salonId together with a service id belonging to somebody else's shop.
 *
 * So every write below is scoped in SQL —
 *
 *     WHERE id = $serviceId AND salon_id = $salon.id
 *
 * — and "0 rows updated" is treated as 403, not as success. There is no
 * read-then-write gap for a race to slip through, because the ownership test
 * and the write are the same statement.
 *
 * ⚠ AND: nothing in this file touches `appointment_items`. That table holds the
 * price and duration SNAPSHOTS taken when the booking was made, so editing a
 * price here can never change what an existing appointment costs
 * (blueprint §4.2, §11.4).
 */

/* ── create ─────────────────────────────────────────────────────────────── */

export async function createService(
  input: unknown,
): Promise<ActionResult<{ serviceId: string }>> {
  try {
    const parsed = createServiceSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    const [last] = await db
      .select({ sortOrder: max(services.sortOrder) })
      .from(services)
      .where(eq(services.salonId, salon.id))

    const [row] = await db
      .insert(services)
      .values({
        salonId: salon.id, // ← the id the DB confirmed, not the one in the input
        name: data.name,
        nameBn: data.nameBn,
        durationMin: data.durationMin,
        priceMinor: data.priceMinor,
        category: data.category,
        isActive: true,
        sortOrder: (last?.sortOrder ?? -1) + 1,
      })
      .returning({ id: services.id })

    revalidatePath('/dashboard/services')
    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok({ serviceId: row.id })
  } catch (error) {
    return toActionError(error)
  }
}

/* ── edit ───────────────────────────────────────────────────────────────── */

/**
 * Editing a price rewrites `services.price_minor` and nothing else. Past
 * appointments keep the `price_minor_snapshot` they were booked at.
 */
export async function updateService(input: unknown): Promise<ActionResult> {
  try {
    const parsed = updateServiceSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    const updated = await db
      .update(services)
      .set({
        name: data.name,
        nameBn: data.nameBn,
        durationMin: data.durationMin,
        priceMinor: data.priceMinor,
        category: data.category,
        updatedAt: new Date(),
      })
      // Both halves matter. The second one is what stops an owner editing
      // another shop's service by pairing it with their own salonId.
      .where(and(eq(services.id, data.serviceId), eq(services.salonId, salon.id)))
      .returning({ id: services.id })

    // 0 rows = that service is not in this salon. Same answer as not found, so
    // probing for which service ids exist tells the caller nothing.
    if (updated.length === 0) return failWith('FORBIDDEN')

    revalidatePath('/dashboard/services')
    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ── hide / restore ─────────────────────────────────────────────────────── */

/**
 * "Remove" is `isActive: false` and nothing more. A hard delete would orphan
 * every `appointment_items.service_id` that ever pointed at it, so there is no
 * delete action in this file and there should never be one (blueprint §11.3).
 */
export async function setServiceActive(input: unknown): Promise<ActionResult> {
  try {
    const parsed = setServiceActiveSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    const updated = await db
      .update(services)
      .set({ isActive: data.isActive, updatedAt: new Date() })
      .where(and(eq(services.id, data.serviceId), eq(services.salonId, salon.id)))
      .returning({ id: services.id })

    if (updated.length === 0) return failWith('FORBIDDEN')

    revalidatePath('/dashboard/services')
    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}
