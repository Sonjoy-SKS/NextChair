import { cache, Suspense } from 'react'
import type { Metadata } from 'next'
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm'
import { AdminFilters, type FilterChip } from '@/components/admin/AdminFilters'
import { AdminPager, AdminResultBar } from '@/components/admin/AdminPager'
import { AdminSalonList } from '@/components/admin/AdminSalonList'
import { AdminScreenHeader } from '@/components/admin/AdminScreenHeader'
import { AdminHeaderSkeleton, AdminListSkeleton } from '@/components/admin/AdminSkeletons'
import {
  parseDir,
  parseSort,
  SALON_SORTS,
  type SalonSort,
  type SortDir,
} from '@/components/admin/adminHref'
import { PageTransition } from '@/components/motion'
import { ErrorState } from '@/components/common/ErrorState'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { salons, services, staff, user, type SalonStatus } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'
import { AuthzError } from '@/lib/utils/errors'
import {
  ADMIN_PAGE_SIZE,
  likeTerm,
  pageCount,
  parseSalonQuery,
  type AdminSalonQuery,
  type RawSearchParams,
} from '@/lib/validation/admin'
import type { AdminSalon } from '@/components/admin/AdminSalonRow'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('admin.title') }
}

/** Moderation is a read of the live table, never a cached snapshot. */
export const dynamic = 'force-dynamic'

const BASE_PATH = '/admin/salons'

const CHIPS: FilterChip[] = [
  { value: null, labelKey: 'admin.statusAll' },
  { value: 'pending', labelKey: 'admin.statusPending' },
  { value: 'active', labelKey: 'admin.statusActive' },
  { value: 'draft', labelKey: 'admin.statusDraft' },
  { value: 'suspended', labelKey: 'admin.statusSuspended' },
]

type PageProps = { searchParams: Promise<RawSearchParams> }

/** The list query plus the column order the console is looking at. */
type SalonView = AdminSalonQuery & { sort: SalonSort | null; dir: SortDir }

/**
 * The moderation queue.
 *
 * Search, status, sort and page all live in the URL, which is what keeps this a
 * Server Component: the filtering and the ordering happen in Postgres, the
 * result is shareable ("the pending queue, by fewest chairs, page 2"), and Back
 * goes back to the previous view.
 *
 * Sort is parsed here rather than in `lib/validation/admin` because it is a
 * panel concern, not a data contract — but it clamps the same way everything
 * else in the query string does: an unknown column falls back to the screen's
 * own ordering rather than reaching the database.
 */
export default async function AdminSalonsPage({ searchParams }: PageProps) {
  const raw = await searchParams
  const view: SalonView = {
    ...parseSalonQuery(raw),
    sort: parseSort(raw.sort, SALON_SORTS),
    dir: parseDir(raw.dir),
  }

  // One key for both boundaries: changing the filter must throw away the old
  // rows rather than leaving them on screen under a new heading.
  const key = `${view.q}|${view.status ?? 'all'}|${view.sort ?? 'default'}|${view.dir}|${view.page}`

  return (
    <PageTransition className="flex flex-col gap-6">
      <Suspense key={`head-${key}`} fallback={<AdminHeaderSkeleton />}>
        <SalonsHeader view={view} />
      </Suspense>

      {/* Renders from the URL alone, so the controls work while the query runs. */}
      <AdminFilters
        basePath={BASE_PATH}
        param="status"
        chips={CHIPS}
        active={view.status}
        q={view.q}
        searchLabelKey="admin.searchSalons"
        sort={view.sort}
        dir={view.dir}
      />

      <Suspense key={`list-${key}`} fallback={<AdminListSkeleton rows={6} />}>
        <SalonResults view={view} />
      </Suspense>
    </PageTransition>
  )
}

/* ── header ─────────────────────────────────────────────────────────────── */

async function SalonsHeader({ view }: { view: SalonView }) {
  const t = await getT()

  let total = 0
  try {
    await requireAdmin()
    total = await countSalons(view.q, view.status)
  } catch (error) {
    // The header is a caption. A failure here must not print a second error
    // above the one the list is already showing.
    console.error('[admin/salons:count]', error)
  }

  return (
    <AdminScreenHeader
      title={t('admin.title')}
      lead={t('admin.salonsLead')}
      count={total}
      countLabel={t('admin.countSalons')}
    />
  )
}

/* ── results ────────────────────────────────────────────────────────────── */

async function SalonResults({ view }: { view: SalonView }) {
  const t = await getT()

  // Belt and braces on top of the layout gate: this reads other people's rows,
  // so it proves the role again before it does.
  let rows: AdminSalon[]
  let total: number
  let page: number
  let pages: number
  try {
    await requireAdmin()

    /*
     * The count runs FIRST and the page is clamped against it before the rows
     * are read.
     *
     * ⚠ This is the fix for a real bug: `?page=9` on a two-page result used to
     * send `OFFSET 160` to the row query while the pager was separately shown
     * `Math.min(9, 2)`. The screen then said "Showing 1–20 of 23" above the
     * words "Nothing matches that". Now both halves are looking at the same
     * page number.
     *
     * Sequential rather than parallel costs nothing: `countSalons` is `cache`d
     * per request, so the header has already paid for this exact query.
     */
    total = await countSalons(view.q, view.status)
    pages = pageCount(total)
    page = Math.min(view.page, pages)
    rows = await loadSalons({ ...view, page })
  } catch (error) {
    if (error instanceof AuthzError) {
      return <ErrorState title={t('admin.forbidden')} body={t('err.forbidden')} />
    }
    console.error('[admin/salons]', error)
    return <ErrorState title={t('admin.loadFailed')} body={t('admin.loadFailedBody')} />
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminResultBar page={page} pages={pages} total={total} />

      <AdminSalonList
        salons={rows}
        basePath={BASE_PATH}
        q={view.q}
        status={view.status}
        sort={view.sort}
        dir={view.dir}
      />

      <AdminPager
        basePath={BASE_PATH}
        page={page}
        pages={pages}
        q={view.q}
        status={view.status}
        sort={view.sort}
        dir={view.dir}
      />
    </div>
  )
}

/* ── queries ────────────────────────────────────────────────────────────── */

/**
 * One WHERE, built once and used by both the page query and the count, so the
 * two can never disagree about what is being looked at.
 *
 * The search spans the salon AND its owner's email — an admin chasing a report
 * has an address far more often than a shop name — which is why `user` is an
 * inner join here rather than a lookup afterwards.
 */
function salonWhere(q: string, status: SalonStatus | null): SQL | undefined {
  const conditions: (SQL | undefined)[] = []

  if (status) conditions.push(eq(salons.status, status))

  if (q) {
    const term = likeTerm(q)
    conditions.push(
      or(ilike(salons.name, term), ilike(salons.area, term), ilike(user.email, term)),
    )
  }

  return conditions.length > 0 ? and(...conditions) : undefined
}

/**
 * Deduped per request on its two primitive arguments, so the header and the
 * pager share one COUNT instead of running the same scan twice.
 */
const countSalons = cache(async (q: string, status: SalonStatus | null): Promise<number> => {
  const [row] = await db
    .select({ n: count() })
    .from(salons)
    .innerJoin(user, eq(user.id, salons.ownerId))
    .where(salonWhere(q, status))
  return row?.n ?? 0
})

/**
 * What the console is sorted by.
 *
 * The default — no `?sort=` at all — is the screen's own opinion: whatever is
 * waiting for a decision sorts to the top, because that is the reason this
 * screen exists. Asking for a column replaces that opinion entirely; keeping
 * "pending first" underneath a name sort would make the alphabet look broken.
 *
 * Every branch ends on `salons.id` so paging is stable: two shops with the same
 * name and the same chair count must not swap places between page 1 and page 2.
 */
function salonOrder(sort: SalonSort | null, dir: SortDir): SQL[] {
  const order = dir === 'desc' ? desc : asc

  switch (sort) {
    case 'name':
      return [order(salons.name), asc(salons.id)]
    case 'owner':
      return [order(user.name), asc(salons.id)]
    case 'services':
      return [order(sql`count(distinct ${services.id})`), asc(salons.id)]
    case 'chairs':
      return [order(sql`count(distinct ${staff.id})`), asc(salons.id)]
    case 'status':
      return [order(statusRank()), asc(salons.id)]
    default:
      return [statusRank(), desc(salons.updatedAt), asc(salons.id)]
  }
}

/** Waiting first, then live, then suspended, then draft. */
function statusRank(): SQL {
  return sql`case ${salons.status} when 'pending' then 0 when 'active' then 1 when 'suspended' then 2 else 3 end`
}

/**
 * One page of salons, with the service and chair counts as aggregates over two
 * left joins. `count(distinct …)` is what stops the two joins multiplying each
 * other. `lat`/`lng` come back ungrouped because the GROUP BY is on the salon's
 * primary key, and Postgres resolves the functional dependency.
 *
 * The version this replaced had no WHERE and no LIMIT: every salon on the
 * platform, on every page view, serialised whole into a client component. At a
 * hundred salons that is wasteful; at ten thousand it is the moderation queue
 * timing out exactly when somebody needs it.
 */
async function loadSalons(view: SalonView): Promise<AdminSalon[]> {
  const rows = await db
    .select({
      id: salons.id,
      name: salons.name,
      area: salons.area,
      city: salons.city,
      status: salons.status,
      lat: salons.lat,
      lng: salons.lng,
      ownerName: user.name,
      ownerEmail: user.email,
      serviceCount: sql<number>`count(distinct ${services.id})::int`,
      staffCount: sql<number>`count(distinct ${staff.id})::int`,
    })
    .from(salons)
    .innerJoin(user, eq(user.id, salons.ownerId))
    .leftJoin(
      services,
      and(eq(services.salonId, salons.id), eq(services.isActive, true)),
    )
    .leftJoin(staff, and(eq(staff.salonId, salons.id), eq(staff.isActive, true)))
    .where(salonWhere(view.q, view.status))
    .groupBy(salons.id, user.name, user.email)
    .orderBy(...salonOrder(view.sort, view.dir))
    .limit(ADMIN_PAGE_SIZE)
    .offset((view.page - 1) * ADMIN_PAGE_SIZE)

  return rows.map(({ lat, lng, ...rest }) => ({
    ...rest,
    // ⚠ GEO: both halves or neither. A salon with one of the two sits at
    // 0°N 0°E, in the Gulf of Guinea — that is not "has a pin".
    hasPin: lat !== null && lng !== null,
  }))
}
