import { z } from 'zod'
import { salonIdSchema, uuidSchema } from './salon'

/**
 * A `block` is time the shop is not taking bookings for: lunch, a prayer break,
 * leave, a dead trimmer. `lib/availability/slots.ts` already subtracts them from
 * every chair's free intervals — this file is the missing half, the shape an
 * owner is allowed to declare one in.
 *
 * ⚠ The owner types a WALL CLOCK on a salon-local DATE, exactly like opening
 * hours. The action converts that to the two `timestamptz` columns using
 * `salon.timezone`; nothing here builds a Date, because this module has no idea
 * what timezone the salon is in and guessing is how a break lands at 3 AM.
 */

/** `HH:MM` (or the `time` column's `HH:MM:SS`), normalised to `HH:MM`. */
const wallClockSchema = z
  .string({ error: 'err.validation' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { error: 'err.validation' })
  .transform((value) => value.slice(0, 5))

const localDateSchema = z
  .string({ error: 'err.validation' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'err.validation' })

/**
 * Presets are stored as a slug so the reason renders in the reader's language;
 * `other` carries the owner's own note, stored verbatim. Display falls back to
 * the raw string, which is what keeps the seed's `'Jumma prayer'` readable.
 */
export const BLOCK_REASONS = ['lunch', 'break', 'leave', 'maintenance', 'other'] as const
export type BlockReason = (typeof BLOCK_REASONS)[number]

export const blockReasonSchema = z.enum(BLOCK_REASONS, { error: 'err.validation' })

export const createBlockSchema = z
  .object({
    salonId: salonIdSchema,
    /** null = the whole salon (power cut, Friday prayer). */
    staffId: uuidSchema.nullish().transform((value) => value ?? null),
    localDate: localDateSchema,
    allDay: z.boolean({ error: 'err.validation' }),
    startsAt: wallClockSchema,
    endsAt: wallClockSchema,
    reason: blockReasonSchema,
    /** Only read when `reason` is `other`. */
    note: z
      .string({ error: 'err.validation' })
      .trim()
      .max(80, { error: 'err.validation' })
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .superRefine((value, ctx) => {
    // A closing time EARLIER than the opening one is legal for a shop that runs
    // past midnight, and the action wraps it by +1440 the same way
    // `windowMinutes` does. Only a zero-length block is nonsense.
    if (!value.allDay && value.startsAt === value.endsAt) {
      ctx.addIssue({ code: 'custom', message: 'blk.badRange', path: ['endsAt'] })
    }

    // `other` IS the note — without one the row would come back as an
    // untranslatable null and the list would call it a "Break".
    if (value.reason === 'other' && value.note === null) {
      ctx.addIssue({ code: 'custom', message: 'auth.required', path: ['note'] })
    }
  })

export const deleteBlockSchema = z.object({
  salonId: salonIdSchema,
  blockId: uuidSchema,
})

export type CreateBlockInput = z.input<typeof createBlockSchema>
export type DeleteBlockInput = z.input<typeof deleteBlockSchema>
