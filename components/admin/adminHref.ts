import { adminQueryString } from '@/lib/validation/admin'

/**
 * One place that knows how to spell an admin list URL.
 *
 * `adminQueryString` in `lib/validation/admin` owns `q`, `status`, `role` and
 * `page`; sorting is a panel concern rather than a data contract, so it is
 * layered on here instead of widening the shared helper. Everything that builds
 * a link on a list screen — the chips, the pager, the sortable column heads —
 * goes through this function, which is what stops a chip tap from silently
 * throwing away the column somebody just sorted by.
 *
 * Values that are at their default are dropped, so the plain queue is still
 * `/admin/salons` and not `/admin/salons?q=&status=&page=1&sort=&dir=asc`.
 */

export type SortDir = 'asc' | 'desc'

export type AdminHrefParams = {
  q?: string
  status?: string | null
  role?: string | null
  page?: number
  sort?: string | null
  dir?: SortDir | null
}

export function adminHref(basePath: string, params: AdminHrefParams): string {
  const base = adminQueryString({
    q: params.q,
    status: params.status,
    role: params.role,
    page: params.page,
  })

  if (!params.sort) return `${basePath}${base}`

  const extra = new URLSearchParams({ sort: params.sort, dir: params.dir ?? 'asc' })
  return `${basePath}${base ? `${base}&` : '?'}${extra.toString()}`
}

/**
 * What a column head should link to.
 *
 * Tapping the column you are already sorted by flips the direction; tapping any
 * other column starts it at its own natural direction — names read A→Z, counts
 * and dates read biggest-first, because that is the row somebody is looking for.
 * Sorting always returns to page 1: page 4 of the old order is a different set
 * of rows in the new one.
 */
export function nextSort(
  column: string,
  activeSort: string | null,
  activeDir: SortDir,
  naturalDir: SortDir = 'asc',
): SortDir {
  if (activeSort !== column) return naturalDir
  return activeDir === 'asc' ? 'desc' : 'asc'
}

/* ── what each list may be sorted by ────────────────────────────────────── */

export const SALON_SORTS = ['name', 'owner', 'services', 'chairs', 'status'] as const
export type SalonSort = (typeof SALON_SORTS)[number]

export const USER_SORTS = ['name', 'email', 'salons', 'joined', 'role'] as const
export type UserSort = (typeof USER_SORTS)[number]

/**
 * A junk `?sort=` must degrade to the screen's own ordering, never 500 the
 * moderation queue — the same rule the rest of the admin query parsing follows.
 */
export function parseSort<T extends string>(
  raw: string | string[] | undefined,
  allowed: readonly T[],
): T | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null
}

export function parseDir(raw: string | string[] | undefined): SortDir {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === 'desc' ? 'desc' : 'asc'
}
