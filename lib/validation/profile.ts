import { z } from 'zod'
import { BD_MOBILE_RE, normalisePhone } from './auth'

/**
 * The account screen's schemas.
 *
 * Client validation is UX; server validation is security (blueprint §2). Every
 * action in `lib/actions/profile.ts` parses through one of these before it
 * touches Better Auth or the database, and every message is a DICTIONARY KEY so
 * the form renders it in the reader's language.
 *
 * ⚠ There is no `userId` in any schema here, and there never will be. The row
 * an action writes is the one behind the session cookie — an id in the body is
 * just a string somebody typed (CLAUDE.md rule 11).
 */

export const NAME_MAX = 80
export const PHONE_MAX = 20

/** Mirrors `emailAndPassword` in lib/auth/auth.ts. Better Auth re-checks both. */
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

/* ── identity ───────────────────────────────────────────────────────────── */

export const profileSchema = z.object({
  name: z
    .string({ error: 'auth.required' })
    .trim()
    .min(1, { error: 'auth.required' })
    .max(NAME_MAX, { error: 'err.validation' }),
  /**
   * Empty clears the number; anything else has to be a real BD mobile.
   * `+880 1712-345678`, `8801712345678` and `01712345678` are the same number,
   * so normalise before validating — a correct number must never be rejected
   * for its punctuation — and store one shape so the shop's `tel:` link works.
   */
  phone: z
    .string()
    .max(PHONE_MAX, { error: 'auth.badPhone' })
    .optional()
    .transform((value) => normalisePhone((value ?? '').trim()))
    .refine((value) => value === '' || BD_MOBILE_RE.test(value), { error: 'auth.badPhone' })
    .transform((value) => (value === '' ? null : value)),
})

export type ProfileInput = z.input<typeof profileSchema>

/* ── password ───────────────────────────────────────────────────────────── */

/**
 * `confirmPassword` is checked here rather than only in the form, because the
 * action is the real API: a typo caught client-side is a courtesy, a typo that
 * silently locks someone out of their account is a bug.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'auth.required' })
      .min(1, { error: 'auth.required' })
      .max(PASSWORD_MAX, { error: 'auth.weakPassword' }),
    newPassword: z
      .string({ error: 'auth.required' })
      .min(PASSWORD_MIN, { error: 'auth.weakPassword' })
      .max(PASSWORD_MAX, { error: 'auth.weakPassword' }),
    confirmPassword: z.string({ error: 'auth.required' }).min(1, { error: 'auth.required' }),
    /** Kick every other device off at the same time. Off by default. */
    signOutOthers: z.boolean().optional(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    error: 'profile.pwMismatch',
    path: ['confirmPassword'],
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    error: 'profile.pwSame',
    path: ['newPassword'],
  })

export type ChangePasswordInput = z.input<typeof changePasswordSchema>

/* ── sessions ───────────────────────────────────────────────────────────── */

/**
 * A session id from the client is a target, not a permission: the DELETE is
 * always scoped to the session user's own rows as well, so hand-editing this
 * to somebody else's session id removes nothing.
 */
export const sessionTargetSchema = z.object({
  sessionId: z
    .string({ error: 'err.notFound' })
    .trim()
    .min(1, { error: 'err.notFound' })
    .max(255, { error: 'err.notFound' }),
})

export type SessionTargetInput = z.input<typeof sessionTargetSchema>

/* ── deletion ───────────────────────────────────────────────────────────── */

/**
 * Deleting an account is irreversible, so the confirmation is not a checkbox:
 * the customer types their own email address. Compared case-insensitively
 * against the SESSION's email inside the action — never against a value that
 * arrived in the same request.
 */
export const deleteAccountSchema = z.object({
  confirmEmail: z
    .string({ error: 'auth.required' })
    .trim()
    .min(1, { error: 'auth.required' })
    .max(254, { error: 'profile.deleteMismatch' })
    .transform((value) => value.toLowerCase()),
})

export type DeleteAccountInput = z.input<typeof deleteAccountSchema>
