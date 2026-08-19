import { z } from 'zod'
import type { MessageKey } from '@/lib/i18n'

/**
 * Client validation is UX; server validation is security (blueprint §2). These
 * schemas run in both places, so the two can never drift apart.
 *
 * Every message is a dictionary KEY, not English. The form renders it through
 * `t()`, which is what lets the same error appear in Bangla without a second
 * copy of the copy.
 */

/**
 * A Bangladeshi mobile number: `01`, an operator digit 3–9, then eight more.
 * `+8801…`, `8801…` and a leading-zero-less `1712345678` are all accepted on
 * the way in and normalised to `01XXXXXXXXX`, because that is the form the shop
 * actually dials.
 */
export const BD_MOBILE_RE = /^01[3-9]\d{8}$/

/** Deliberately stricter than the RFC and looser than a parser: it only has to
    catch the typo before the account is created. */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

export function normalisePhone(input: string): string {
  const compact = input.replace(/[\s\-()]/g, '')
  if (compact.startsWith('+880')) return `0${compact.slice(4)}`
  if (compact.startsWith('880')) return `0${compact.slice(3)}`
  if (/^1[3-9]\d{8}$/.test(compact)) return `0${compact}`
  return compact
}

export function isValidBdMobile(input: string): boolean {
  return BD_MOBILE_RE.test(normalisePhone(input))
}

const REQUIRED: MessageKey = 'auth.required'
const BAD_EMAIL: MessageKey = 'auth.badEmail'
const BAD_PHONE: MessageKey = 'auth.badPhone'
const WEAK_PASSWORD: MessageKey = 'auth.weakPassword'

export const emailSchema = z
  .string()
  .trim()
  .min(1, REQUIRED)
  .max(200, BAD_EMAIL)
  .refine((value) => EMAIL_RE.test(value), { message: BAD_EMAIL })
  .transform((value) => value.toLowerCase())

export const passwordSchema = z.string().min(8, WEAK_PASSWORD).max(128, WEAK_PASSWORD)

export const nameSchema = z.string().trim().min(2, REQUIRED).max(80, REQUIRED)

/**
 * Optional, but never silently wrong: an empty box is fine, a half-typed number
 * is not. The shop rings this number when the queue moves, so a typo here is a
 * customer who never gets told.
 */
export const phoneSchema = z
  .string()
  .transform((value) => normalisePhone(value.trim()))
  .refine((value) => value === '' || BD_MOBILE_RE.test(value), { message: BAD_PHONE })
  .transform((value) => (value === '' ? null : value))

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, REQUIRED),
})

export const signupSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
})

/** `?as=owner` on the signup URL. Anything else is a customer. */
export const signupRoleSchema = z.enum(['customer', 'owner']).catch('customer')

export const localeSchema = z.enum(['en', 'bn'])

export type LoginInput = z.infer<typeof loginSchema>
export type SignupInput = z.infer<typeof signupSchema>
export type SignupRole = z.infer<typeof signupRoleSchema>
export type LocaleInput = z.infer<typeof localeSchema>

const KNOWN_KEYS = new Set<string>([
  'auth.required',
  'auth.badEmail',
  'auth.badOrigin',
  'auth.badPhone',
  'auth.weakPassword',
  'auth.invalid',
  'auth.emailTaken',
  'auth.failed',
  'err.validation',
])

function isMessageKey(value: string): value is MessageKey {
  return KNOWN_KEYS.has(value)
}

/**
 * Zod issues → `{ field: MessageKey }`, the shape `ActionErr.fields` wants.
 * An unrecognised message falls back to the generic key rather than leaking a
 * raw Zod string into the UI.
 */
export function fieldErrors(error: z.ZodError): Record<string, MessageKey> {
  const out: Record<string, MessageKey> = {}
  for (const issue of error.issues) {
    const field = issue.path[0]
    if (typeof field !== 'string' || field in out) continue
    out[field] = isMessageKey(issue.message) ? issue.message : 'err.validation'
  }
  return out
}

/**
 * Better Auth's API error → a dictionary key.
 *
 * A raw API string must never reach the screen: it is English-only, it is
 * written for a developer, and "Invalid email or password" from an upstream
 * library is not copy anyone here approved. Anything unrecognised becomes
 * `auth.failed`, which at least tells the reader what to do next.
 */
export function mapAuthError(error: { code?: string; status?: number } | null): MessageKey {
  const code = error?.code?.toUpperCase() ?? ''

  if (
    code.includes('INVALID_EMAIL_OR_PASSWORD') ||
    code.includes('INVALID_PASSWORD') ||
    code.includes('USER_NOT_FOUND') ||
    code.includes('CREDENTIAL_ACCOUNT_NOT_FOUND')
  ) {
    return 'auth.invalid'
  }
  if (code.includes('USER_ALREADY_EXISTS') || code.includes('EMAIL_ALREADY')) {
    return 'auth.emailTaken'
  }
  if (code.includes('PASSWORD_TOO_SHORT') || code.includes('PASSWORD_TOO_LONG')) {
    return 'auth.weakPassword'
  }
  // Checked BEFORE the INVALID_EMAIL test below, which would otherwise never
  // match it but reads as though it might. A rejected origin is a setup
  // problem, not a wrong password, and saying "email and password do not
  // match" would send the reader off retyping correct credentials.
  if (code.includes('INVALID_ORIGIN')) return 'auth.badOrigin'
  if (code.includes('INVALID_EMAIL')) return 'auth.badEmail'
  if (code.includes('TOO_MANY') || error?.status === 429) return 'err.rateLimited'
  // status 0 is fetch never reaching the server — a dead connection, not a
  // rejected login, and the reader needs to be told the difference.
  if (error?.status === 0 || error?.status === 503) return 'err.network'

  return 'auth.failed'
}
