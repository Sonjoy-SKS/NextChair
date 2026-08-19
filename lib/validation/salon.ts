import { z } from 'zod'
import { en } from '@/lib/i18n/en'
import type { MessageKey } from '@/lib/i18n'
import { isAllowedImageUrl } from '@/lib/image-hosts'

/**
 * Client validation is UX; server validation is security (blueprint §2). Every
 * Server Action parses its input through one of these before it touches the DB.
 *
 * Every message on every check is a DICTIONARY KEY, not English. The action
 * hands those keys back in `ActionErr.fields`, so the form renders them in the
 * reader's language and no copy escapes lib/i18n/en.ts.
 */

/* ── shared pieces ──────────────────────────────────────────────────────── */

function isMessageKey(value: string): value is MessageKey {
  return Object.prototype.hasOwnProperty.call(en, value)
}

/**
 * Zod issues → `{ field: MessageKey }` for `fail(code, message, fields)`.
 * A message that is not a dictionary key (a built-in Zod string that slipped
 * through) degrades to the generic key rather than printing English at the user.
 */
export function fieldErrors(error: z.ZodError): Record<string, MessageKey> {
  const out: Record<string, MessageKey> = {}
  for (const issue of error.issues) {
    const field = issue.path.map(String).join('.') || '_'
    if (field in out) continue
    out[field] = isMessageKey(issue.message) ? issue.message : 'err.validation'
  }
  return out
}

export const salonIdSchema = z.uuid({ error: 'err.notFound' })
export const uuidSchema = z.uuid({ error: 'err.notFound' })

const requiredText = (min: number, max: number) =>
  z
    .string({ error: 'auth.required' })
    .trim()
    .min(min, { error: 'auth.required' })
    .max(max, { error: 'err.validation' })

const optionalText = (max: number) =>
  z
    .string({ error: 'err.validation' })
    .trim()
    .max(max, { error: 'err.validation' })
    .nullish()
    .transform((value) => (value ? value : null))

/** BD mobile, with or without the +880. The shop's callback number. */
const phoneSchema = z
  .string({ error: 'auth.required' })
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ''))
  .refine((value) => /^(?:01[3-9]\d{8}|\+8801[3-9]\d{8})$/.test(value), {
    error: 'auth.badPhone',
  })

/**
 * ⚠ Latitude is the −90..90 one. See the comment at the save site in
 * lib/actions/salon.ts before you touch either of these.
 */
const latSchema = z
  .number({ error: 'err.validation' })
  .min(-90, { error: 'err.validation' })
  .max(90, { error: 'err.validation' })

const lngSchema = z
  .number({ error: 'err.validation' })
  .min(-180, { error: 'err.validation' })
  .max(180, { error: 'err.validation' })

/** `HH:MM` or `HH:MM:SS` (what the `time` column hands back), normalised to `HH:MM`. */
const wallClockSchema = z
  .string({ error: 'err.validation' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { error: 'err.validation' })
  .transform((value) => value.slice(0, 5))

/* ── salon ──────────────────────────────────────────────────────────────── */

const salonDetailFields = {
  name: requiredText(2, 80),
  phone: phoneSchema,
  area: requiredText(2, 80),
  city: requiredText(2, 80),
  addressLine: optionalText(200),
  about: optionalText(500),
}

/**
 * No `ownerId` and no `status`. Both come from the server — an ownerId in the
 * input would be a free salon for whoever asked.
 */
export const createSalonSchema = z.object({
  ...salonDetailFields,
  lat: latSchema.nullish(),
  lng: lngSchema.nullish(),
})

export const updateSalonDetailsSchema = z.object({
  salonId: salonIdSchema,
  ...salonDetailFields,
})

export const updateSalonSettingsSchema = z.object({
  salonId: salonIdSchema,
  autoConfirm: z.boolean({ error: 'err.validation' }),
  acceptsWalkins: z.boolean({ error: 'err.validation' }),
  slotStepMin: z.union([z.literal(15), z.literal(30)], { error: 'err.validation' }),
  bufferMin: z
    .number({ error: 'err.validation' })
    .int({ error: 'err.validation' })
    .min(0, { error: 'err.validation' })
    .max(60, { error: 'err.validation' }),
  minLeadMin: z
    .number({ error: 'err.validation' })
    .int({ error: 'err.validation' })
    .min(0, { error: 'err.validation' })
    .max(240, { error: 'err.validation' }),
})

/**
 * The cover photo saves on its OWN, separately from the booking rules above.
 *
 * It used to be one field inside `updateSalonSettings`, which meant a rejected
 * photo URL took the whole section down with it: an owner who had once pasted a
 * Facebook link could not change auto-confirm, walk-ins, slot step, buffer or
 * lead time ever again. They tapped Save, got a message about a photo, and
 * nothing persisted. Two unrelated jobs sharing one submit is what made a
 * working form look broken.
 *
 * A well-formed URL is not enough on its own either. `next/image` THROWS at
 * render time for a host outside `next.config.ts`'s `remotePatterns`, and this
 * image is rendered on the PUBLIC salon page — so a link that passes `z.url()`
 * would save cleanly and then 500 the page for every visitor, with no signal to
 * the owner that they had caused it. The allowlist is shared with
 * next.config.ts (lib/image-hosts.ts) rather than duplicated, so the two can
 * never drift apart.
 */
export const updateSalonCoverSchema = z.object({
  salonId: salonIdSchema,
  coverImageUrl: z
    .union([
      z
        .url({ error: 'set.coverBadUrl' })
        .refine(isAllowedImageUrl, { error: 'set.coverHostInvalid' }),
      z.literal(''),
    ])
    .nullish()
    .transform((value) => (value ? value : null)),
})

export const setSalonLocationSchema = z.object({
  salonId: salonIdSchema,
  lat: latSchema,
  lng: lngSchema,
})

export const setSalonOpenSchema = z.object({
  salonId: salonIdSchema,
  isOpenNow: z.boolean({ error: 'err.validation' }),
})

export const submitForReviewSchema = z.object({ salonId: salonIdSchema })

/* ── opening hours ──────────────────────────────────────────────────────── */

export const hoursDaySchema = z.object({
  /** 0 = Sunday … 6 = Saturday, matching JS `getDay()` and `salon_hours.weekday`. */
  weekday: z
    .number({ error: 'err.validation' })
    .int({ error: 'err.validation' })
    .min(0, { error: 'err.validation' })
    .max(6, { error: 'err.validation' }),
  opensAt: wallClockSchema,
  closesAt: wallClockSchema,
  isClosed: z.boolean({ error: 'err.validation' }),
})

/**
 * All seven days, every time. There is no partial hours write — the row set is
 * keyed by (salonId, weekday), so there is no child id for a caller to forge.
 */
export const saveHoursSchema = z
  .object({
    salonId: salonIdSchema,
    days: z.array(hoursDaySchema).length(7, { error: 'err.validation' }),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<number>()
    value.days.forEach((day, index) => {
      if (seen.has(day.weekday)) {
        ctx.addIssue({
          code: 'custom',
          message: 'err.validation',
          path: ['days', index, 'weekday'],
        })
      }
      seen.add(day.weekday)

      // A shop open till 1 AM is legal and the slot engine handles it, so a
      // closing time EARLIER than the opening time is allowed on purpose.
      // A zero-length day is the only nonsense.
      if (!day.isClosed && day.opensAt === day.closesAt) {
        ctx.addIssue({
          code: 'custom',
          message: 'hours.invalid',
          path: ['days', index, 'closesAt'],
        })
      }
    })
    if (seen.size !== 7) {
      ctx.addIssue({ code: 'custom', message: 'err.validation', path: ['days'] })
    }
  })

export type CreateSalonInput = z.input<typeof createSalonSchema>
export type UpdateSalonDetailsInput = z.input<typeof updateSalonDetailsSchema>
export type UpdateSalonSettingsInput = z.input<typeof updateSalonSettingsSchema>
export type UpdateSalonCoverInput = z.input<typeof updateSalonCoverSchema>
export type SetSalonLocationInput = z.input<typeof setSalonLocationSchema>
export type SetSalonOpenInput = z.input<typeof setSalonOpenSchema>
export type SaveHoursInput = z.input<typeof saveHoursSchema>
export type HoursDayInput = z.input<typeof hoursDaySchema>
export type SubmitForReviewInput = z.input<typeof submitForReviewSchema>
