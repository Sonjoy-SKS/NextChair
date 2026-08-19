'use server'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { requireUserAction } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { appointments, reviews, salons } from '@/lib/db/schema'
import {
  fail,
  isUniqueViolation,
  ok,
  toActionError,
  type ActionResult,
} from '@/lib/utils/errors'
import { reviewSchema, type ReviewInput } from '@/lib/validation/review'

/**
 * One review per visit, and only for a visit you actually had.
 *
 * Both halves of that sentence are checked against the DATABASE row, never
 * against anything the form sent: the customer id comes from the session and is
 * compared with `appointments.customer_id`, and the status must already be
 * `completed`. A client that posts someone else's appointment id gets the same
 * answer as a client that posts a made-up one.
 */
export async function submitReview(
  input: ReviewInput,
): Promise<ActionResult<{ reviewId: string }>> {
  try {
    const user = await requireUserAction()

    const parsed = reviewSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation')
    const { appointmentId, rating, comment } = parsed.data

    const [visit] = await db
      .select({
        id: appointments.id,
        salonId: appointments.salonId,
        customerId: appointments.customerId,
        status: appointments.status,
        customerName: appointments.customerName,
        slug: salons.slug,
      })
      .from(appointments)
      .innerJoin(salons, eq(salons.id, appointments.salonId))
      .where(eq(appointments.id, appointmentId))
      .limit(1)

    // Not found, not yours, and not finished all say the same thing. Anything
    // more specific is a way to ask the server which appointment ids exist.
    if (!visit || visit.customerId !== user.id || visit.status !== 'completed') {
      return fail('FORBIDDEN', 'review.notYours')
    }

    let reviewId: string
    try {
      const [row] = await db
        .insert(reviews)
        .values({
          salonId: visit.salonId,
          appointmentId: visit.id,
          customerId: user.id,
          // Snapshot, exactly like the appointment's own copy: the review
          // outlives the account (`customer_id` is ON DELETE SET NULL).
          customerName: visit.customerName || user.name,
          rating,
          comment: comment ?? null,
        })
        .returning({ id: reviews.id })
      reviewId = row.id
    } catch (error) {
      // `reviews.appointment_id` is UNIQUE, so the second review loses in the
      // database rather than in a SELECT we raced against. Checking first and
      // inserting after is the same bug as an app-level "is this slot free?"
      // check — two requests can both read "no review yet".
      if (isUniqueViolation(error)) return fail('CONFLICT', 'review.already')
      throw error
    }

    revalidatePath(`/salon/${visit.slug}`)
    revalidatePath('/bookings')
    revalidatePath('/profile')
    return ok({ reviewId })
  } catch (error) {
    return toActionError(error)
  }
}
