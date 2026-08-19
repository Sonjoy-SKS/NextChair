import { cache, Suspense } from 'react'
import type { Metadata } from 'next'
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm'
import { formatInTimeZone } from 'date-fns-tz'
import { AdminFilters, type FilterChip } from '@/components/admin/AdminFilters'
import { AdminPager, AdminResultBar } from '@/components/admin/AdminPager'
import { AdminScreenHeader } from '@/components/admin/AdminScreenHeader'
import { AdminHeaderSkeleton, AdminListSkeleton } from '@/components/admin/AdminSkeletons'
import { AdminUserList } from '@/components/admin/AdminUserList'
import {
  parseDir,
  parseSort,
  USER_SORTS,
  type SortDir,
  type UserSort,
} from '@/components/admin/adminHref'
import { PageTransition } from '@/components/motion'
import { ErrorState } from '@/components/common/ErrorState'
import { requireAdmin } from '@/lib/auth/guards'
import { DEFAULT_TIMEZONE } from '@/lib/constants'
import { db } from '@/lib/db'
import { salons, user, type Role } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'
import { AuthzError } from '@/lib/utils/errors'
import {
  ADMIN_PAGE_SIZE,
  likeTerm,
  pageCount,
  parseUserQuery,
  type AdminUserQuery,
  type RawSearchParams,
} from '@/lib/validation/admin'
import type { AdminUser } from '@/components/admin/AdminUserRow'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('admin.usersTitle') }
}

export const dynamic = 'force-dynamic'

const BASE_PATH = '/admin/users'

const CHIPS: FilterChip[] = [
  { value: null, labelKey: 'admin.roleAll' },
  { value: 'customer', labelKey: 'profile.roleCustomer' },
  { value: 'owner', labelKey: 'profile.roleOwner' },
  { value: 'admin', labelKey: 'profile.roleAdmin' },
]

type PageProps = { searchParams: Promise<RawSearchParams> }

type UserView = AdminUserQuery & { sort: UserSort | null; dir: SortDir }

/**
 * Who is on the platform, and what they are allowed to do.
 *
 * ⚠ The acting admin's id is read from the SESSION here and passed down purely
 * so a row can grey out its own controls (CLAUDE.md rule 11). It is never an
 * input to anything: `setUserRole` and `signOutUserEverywhere` each re-derive
 * the actor from the session and refuse a self-target on their own.
 */
export default async function AdminUsersPage({ searchParams }: PageProps) {
  const raw = await searchParams
  const view: UserView = {
    ...parseUserQuery(raw),
    sort: parseSort(raw.sort, USER_SORTS),
    dir: parseDir(raw.dir),
  }

  const key = `${view.q}|${view.role ?? 'all'}|${view.sort ?? 'default'}|${view.dir}|${view.page}`

  return (
    <PageTransition className="flex flex-col gap-6">
      <Suspense
        key={`head-${key}`}
        fallback={<AdminHeaderSkeleton title="10rem" lead="22rem" />}
      >
        <UsersHeader view={view} />
      </Suspense>

      <AdminFilters
        basePath={BASE_PATH}
        param="role"
        chips={CHIPS}
        active={view.role}
        q={view.q}
        searchLabelKey="admin.searchUsers"
        sort={view.sort}
        dir={view.dir}
      />

      <Suspense key={`list-${key}`} fallback={<AdminListSkeleton rows={6} />}>
        <UserResults view={view} />
      </Suspense>
    </PageTransition>
  )
}

/* ── header ─────────────────────────────────────────────────────────────── */

async function UsersHeader({ view }: { view: UserView }) {
  const t = await getT()

  let total = 0
  try {
    await requireAdmin()
    total = await countUsers(view.q, view.role)
  } catch (error) {
    console.error('[admin/users:count]', error)
  }

  return (
    <AdminScreenHeader
      title={t('admin.usersTitle')}
      lead={t('admin.usersLead')}
      count={total}
      countLabel={t('admin.countUsers')}
    />
  )
}

/* ── results ────────────────────────────────────────────────────────────── */

async function UserResults({ view }: { view: UserView }) {
  const t = await getT()

  let rows: AdminUser[]
  let total: number
  let page: number
  let pages: number
  let currentUserId: string
  try {
    const admin = await requireAdmin()
    currentUserId = admin.id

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
     * Sequential rather than parallel costs nothing: `countUsers` is `cache`d
     * per request, so the header has already paid for this exact query.
     */
    total = await countUsers(view.q, view.role)
    pages = pageCount(total)
    page = Math.min(view.page, pages)
    rows = await loadUsers({ ...view, page })
  } catch (error) {
    if (error instanceof AuthzError) {
      return <ErrorState title={t('admin.forbidden')} body={t('err.forbidden')} />
    }
    console.error('[admin/users]', error)
    return <ErrorState title={t('admin.loadFailed')} body={t('admin.loadFailedBody')} />
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminResultBar page={page} pages={pages} total={total} />

      <AdminUserList
        users={rows}
        currentUserId={currentUserId}
        basePath={BASE_PATH}
        q={view.q}
        role={view.role}
        sort={view.sort}
        dir={view.dir}
      />

      <AdminPager
        basePath={BASE_PATH}
        page={page}
        pages={pages}
        q={view.q}
        role={view.role}
        sort={view.sort}
        dir={view.dir}
      />
    </div>
  )
}

/* ── queries ────────────────────────────────────────────────────────────── */

/**
 * One WHERE for the page and the count, so the two cannot disagree.
 *
 * The three text columns are OR'd — one term, three places it might live — and
 * that whole group is AND'd with the role filter. `phone` is nullable, and
 * `ILIKE` against NULL is NULL, which simply drops those rows from the OR
 * rather than matching them.
 */
function userWhere(q: string, role: Role | null): SQL | undefined {
  const conditions: (SQL | undefined)[] = []

  if (role) conditions.push(eq(user.role, role))

  if (q) {
    const term = likeTerm(q)
    conditions.push(
      or(ilike(user.name, term), ilike(user.email, term), ilike(user.phone, term)),
    )
  }

  return conditions.length > 0 ? and(...conditions) : undefined
}

const countUsers = cache(async (q: string, role: Role | null): Promise<number> => {
  const [row] = await db.select({ n: count() }).from(user).where(userWhere(q, role))
  return row?.n ?? 0
})

/**
 * What the console is sorted by. Newest account first is the default, because
 * the row somebody is looking for is nearly always the one that just appeared.
 *
 * Every branch ends on `user.id` so paging is stable: two accounts created in
 * the same second must not swap places between page 1 and page 2.
 */
function userOrder(sort: UserSort | null, dir: SortDir): SQL[] {
  const order = dir === 'desc' ? desc : asc

  switch (sort) {
    case 'name':
      return [order(user.name), asc(user.id)]
    case 'email':
      return [order(user.email), asc(user.id)]
    case 'salons':
      return [order(sql`count(distinct ${salons.id})`), asc(user.id)]
    case 'joined':
      return [order(user.createdAt), asc(user.id)]
    case 'role':
      // Not alphabetical: an admin scanning for privilege wants the powerful
      // accounts at one end, and "admin, owner, customer" is that order.
      return [order(sql`case ${user.role} when 'admin' then 0 when 'owner' then 1 else 2 end`), asc(user.id)]
    default:
      return [desc(user.createdAt), asc(user.id)]
  }
}

/**
 * One page of accounts, with the number of salons each one owns.
 *
 * That count is not decoration: it is the fact that decides whether an owner
 * can be demoted at all (`setUserRole` refuses while it is above zero), so the
 * screen shows the admin the same number the action will check.
 *
 * The join is on `salons.ownerId` regardless of role, because the point is to
 * catch exactly the mismatch — an account holding shops that no longer reads as
 * an owner, or the reverse.
 */
async function loadUsers(view: UserView): Promise<AdminUser[]> {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      salonCount: sql<number>`count(distinct ${salons.id})::int`,
    })
    .from(user)
    .leftJoin(salons, eq(salons.ownerId, user.id))
    .where(userWhere(view.q, view.role))
    .groupBy(user.id)
    .orderBy(...userOrder(view.sort, view.dir))
    .limit(ADMIN_PAGE_SIZE)
    .offset((view.page - 1) * ADMIN_PAGE_SIZE)

  return rows.map(({ createdAt, ...rest }) => ({
    ...rest,
    // Formatted on the server so no timezone library reaches the client bundle.
    // Latin digits and the platform timezone: this is a working screen, not a
    // customer's ticket (design-system §3).
    joinedLabel: formatInTimeZone(createdAt, DEFAULT_TIMEZONE, 'd MMM yyyy'),
  }))
}
