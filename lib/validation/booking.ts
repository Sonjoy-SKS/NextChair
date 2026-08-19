import { z } from 'zod'

/**
 * Client validation is UX; server validation is security (blueprint §2).
 * Every one of these schemas is parsed on the SERVER before anything is read
 * from or written to the database.
 *
 * ⚠ Note what is NOT in here: price, duration and total. A booking payload
 * carries service *ids* and nothing else about money or time-cost, because a
 * client-sent price is a free haircut (blueprint §11.4). The server recomputes
 * both from the `services` rows inside the transaction.
 */

/** More than this in one visit is a data-entry accident, not a booking. */
export const MAX_SERVICES_PER_BOOKING = 6
export const MAX_NOTES_LEN = 300

/** A simple per-user rate limit — a `created_at` count, no Redis at this scale. */
export const RATE_LIMIT_WINDOW_MS = 60_000
export const RATE_LIMIT_MAX = 5

export const salonIdSchema = z.uuid()
export const appointmentIdSchema = z.uuid()

/** Salon-local calendar date, `YYYY-MM-DD`. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number)
    const probe = new Date(Date.UTC(y, m - 1, d))
    return (
      probe.getUTCFullYear() === y &&
      probe.getUTCMonth() === m - 1 &&
      probe.getUTCDate() === d
    )
  }, 'That is not a real date.')

/** Duplicates are silently collapsed rather than rejected — the UI can double-tap. */
export const serviceIdsSchema = z
  .array(z.uuid())
  .min(1, 'Pick at least one service.')
  .max(MAX_SERVICES_PER_BOOKING, 'That is too many services for one visit.')
  .transform((ids) => [...new Set(ids)])

/** `?serviceIds=a,b,c` — the shape the slots route receives. */
export const serviceIdsCsvSchema = z
  .string()
  .transform((value) => value.split(',').map((part) => part.trim()).filter(Boolean))
  .pipe(serviceIdsSchema)

/** An ISO instant from the client, turned into a Date once and only here. */
export const instantSchema = z
  .string()
  .min(1)
  .refine((value) => Number.isFinite(Date.parse(value)), 'That is not a valid time.')
  .transform((value) => new Date(value))

export const notesSchema = z
  .string()
  .trim()
  .max(MAX_NOTES_LEN, 'Keep the note short.')
  .optional()

/* ── Server Action inputs ────────────────────────────────────────────────── */

export const createBookingSchema = z.object({
  salonId: salonIdSchema,
  serviceIds: serviceIdsSchema,
  startsAt: instantSchema,
  notes: notesSchema,
})

export const joinWalkInQueueSchema = z.object({
  salonId: salonIdSchema,
  serviceIds: serviceIdsSchema,
  notes: notesSchema,
})

export const cancelBookingSchema = z.object({
  appointmentId: appointmentIdSchema,
})

/** What the client hands over: ISO strings, never Dates. */
export type CreateBookingInput = z.input<typeof createBookingSchema>
export type JoinWalkInQueueInput = z.input<typeof joinWalkInQueueSchema>

/* ── Route handler queries ───────────────────────────────────────────────── */

export const slotsQuerySchema = z.object({
  date: localDateSchema,
  serviceIds: serviceIdsCsvSchema,
})

export const salonRouteParamsSchema = z.object({
  id: salonIdSchema,
})
