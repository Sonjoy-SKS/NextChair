import { z } from 'zod'
import type { Role, SalonStatus } from '@/lib/db/schema'

/**
 * Admin input contracts.
 *
 * Two different jobs live here and they are deliberately not written the same
 * way:
 *
 * 1. **Action input** — Zod, because it is a security boundary. Everything an
 *    admin Server Action accepts is parsed here first, and every message is a
 *    dictionary KEY so the panel renders it in the reader's language.
 *
 * 2. **Query strings** — plain functions, because `?q=&status=&page=` is
 *    display state, not authority. A junk value must degrade to the default
 *    rather than 500 a moderation screen, so these clamp instead of throwing.
 *
 * ⚠ The one rule worth reading twice: `ASSIGNABLE_ROLES` does not contain
 * `admin`. Promotion to admin is a database operation, not a browser one, and
 * the schema is the first of the two places that says so — `setUserRole` in
 * lib/actions/admin.ts re-checks the target's current role as well, so neither
 * direction of the admin boundary can be crossed from a request body.
 */

/* ── action input ───────────────────────────────────────────────────────── */

const salonId = z.uuid({ error: 'err.notFound' })

/** Better Auth ids are opaque text, not uuids — never `z.uuid()` here. */
const userId = z
  .string({ error: 'err.notFound' })
  .trim()
  .min(1, { error: 'err.notFound' })
  .max(255, { error: 'err.notFound' })

export const REASON_MAX = 300

/** Approve and restore need nothing but the id: they take something away from nobody. */
export const salonDecisionSchema = z.object({ salonId })

/**
 * Reject REQUIRES a reason. An owner whose salon silently reverts to draft has
 * no idea what to fix, and the queue fills up with the same submission again.
 */
export const rejectSalonSchema = z.object({
  salonId,
  reason: z
    .string({ error: 'admin.reasonRequired' })
    .trim()
    .min(4, { error: 'admin.reasonRequired' })
    .max(REASON_MAX, { error: 'err.validation' }),
})

/**
 * Suspend allows an empty reason — an emergency takedown at 9pm should not be
 * blocked on prose — but the field is there and it reaches the owner.
 */
export const suspendSalonSchema = z.object({
  salonId,
  reason: z
    .string({ error: 'err.validation' })
    .trim()
    .max(REASON_MAX, { error: 'err.validation' })
    .nullish()
    .transform((value) => (value ? value : null)),
})

/** The roles an admin may assign FROM THE BROWSER. `admin` is absent on purpose. */
export const ASSIGNABLE_ROLES = ['customer', 'owner'] as const
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number]

export const setUserRoleSchema = z.object({
  userId,
  role: z.enum(ASSIGNABLE_ROLES, { error: 'admin.adminLocked' }),
})

export const userTargetSchema = z.object({ userId })

export type SalonDecisionInput = z.input<typeof salonDecisionSchema>
export type RejectSalonInput = z.input<typeof rejectSalonSchema>
export type SuspendSalonInput = z.input<typeof suspendSalonSchema>
export type SetUserRoleInput = z.input<typeof setUserRoleSchema>
export type UserTargetInput = z.input<typeof userTargetSchema>

/* ── query strings ──────────────────────────────────────────────────────── */

export const ADMIN_PAGE_SIZE = 20
export const SEARCH_MAX = 80

/** What `searchParams` hands a page: one value, several, or nothing. */
export type RawSearchParams = Record<string, string | string[] | undefined>

export const SALON_STATUSES = ['draft', 'pending', 'active', 'suspended'] as const
export const USER_ROLES = ['customer', 'owner', 'admin'] as const

export type AdminSalonQuery = {
  q: string
  status: SalonStatus | null
  page: number
}

export type AdminUserQuery = {
  q: string
  role: Role | null
  page: number
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function readSearch(raw: string | string[] | undefined): string {
  return first(raw).trim().slice(0, SEARCH_MAX)
}

function readPage(raw: string | string[] | undefined): number {
  const n = Number.parseInt(first(raw), 10)
  // NaN, 0, -3 and 1e9 all mean "page 1" rather than "crash the moderation queue".
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, 9_999)
}

export function parseSalonQuery(raw: RawSearchParams): AdminSalonQuery {
  const status = first(raw.status)
  return {
    q: readSearch(raw.q),
    status: (SALON_STATUSES as readonly string[]).includes(status)
      ? (status as SalonStatus)
      : null,
    page: readPage(raw.page),
  }
}

export function parseUserQuery(raw: RawSearchParams): AdminUserQuery {
  const role = first(raw.role)
  return {
    q: readSearch(raw.q),
    role: (USER_ROLES as readonly string[]).includes(role) ? (role as Role) : null,
    page: readPage(raw.page),
  }
}

/**
 * `%` and `_` are wildcards to `ILIKE`. A shop actually called "Cut_Above" must
 * not match "CutXAbove", so they are escaped before the term is wrapped.
 * The backslash is the default escape character in Postgres `LIKE`.
 */
export function likeTerm(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
}

/** Rebuilds `?q=…&status=…&page=…`, dropping anything at its default. */
export function adminQueryString(params: {
  q?: string
  status?: string | null
  role?: string | null
  page?: number
}): string {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.status) search.set('status', params.status)
  if (params.role) search.set('role', params.role)
  if (params.page && params.page > 1) search.set('page', String(params.page))
  const query = search.toString()
  return query ? `?${query}` : ''
}

/** Total pages for a result count, never zero — an empty list is still page 1 of 1. */
export function pageCount(total: number, size = ADMIN_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size))
}
