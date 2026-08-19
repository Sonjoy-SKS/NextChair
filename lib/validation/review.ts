import { z } from 'zod'

/**
 * Client validation is UX; server validation is security (blueprint §2). This
 * schema is parsed inside the Server Action, never only in the form.
 *
 * The rating bound is duplicated on purpose: `reviews.rating` carries a CHECK
 * constraint in the database, and this is the friendly half of the same rule.
 */

export const RATING_MIN = 1
export const RATING_MAX = 5
export const COMMENT_MAX = 500

/** The five values a star row can hold, so the UI never invents a sixth. */
export const RATING_VALUES = [1, 2, 3, 4, 5] as const

export const reviewSchema = z.object({
  appointmentId: z.uuid(),
  /** Integer 1..5. A half star is not a thing a barber can act on. */
  rating: z.number().int().min(RATING_MIN).max(RATING_MAX),
  /**
   * Optional. An empty textarea arrives as `''`, which means "no comment"
   * rather than "a comment of length zero" — normalise it to undefined here so
   * the column stores NULL.
   */
  comment: z
    .string()
    .trim()
    .max(COMMENT_MAX)
    .optional()
    .transform((value) => (value ? value : undefined)),
})

export type ReviewInput = z.input<typeof reviewSchema>
export type ReviewValues = z.output<typeof reviewSchema>
