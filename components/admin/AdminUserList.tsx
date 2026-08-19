'use client'

import { Stagger } from '@/components/motion'
import { EmptyState } from '@/components/common/EmptyState'
import { AdminUserRow, RoleTag, UserActions, type AdminUser } from './AdminUserRow'
import {
  AdminSortTH,
  AdminTable,
  AdminTBody,
  AdminTD,
  AdminTH,
  AdminTHead,
  AdminTR,
  type SortState,
} from './AdminTable'
import { adminHref, nextSort, type SortDir, type UserSort } from './adminHref'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { Role } from '@/lib/db/schema'

/**
 * The same two shapes as the salon queue: a real table from `xl` up, the touch
 * cards below it. See `AdminSalonList` for why.
 *
 * `currentUserId` is the SESSION user's id, read on the server and passed down
 * so a row can grey out its own actions. It is a rendering hint and nothing
 * else — the actions behind those menus re-derive the acting admin from the
 * session and refuse a self-target regardless of what the browser believes.
 */

export type AdminUserListProps = {
  users: AdminUser[]
  currentUserId: string
  basePath: string
  q: string
  role: Role | null
  sort: UserSort | null
  dir: SortDir
}

/** `table-fixed` needs these plus the actions head to add up to 100%. */
const COLUMNS: ReadonlyArray<{
  key: UserSort
  labelKey: MessageKey
  align: 'start' | 'end'
  natural: SortDir
  width: string
}> = [
  { key: 'name', labelKey: 'polish.colName', align: 'start', natural: 'asc', width: '20%' },
  { key: 'email', labelKey: 'polish.colEmail', align: 'start', natural: 'asc', width: '22%' },
  { key: 'salons', labelKey: 'polish.colSalonsOwned', align: 'end', natural: 'desc', width: '8%' },
  { key: 'joined', labelKey: 'polish.colJoined', align: 'start', natural: 'desc', width: '13%' },
  { key: 'role', labelKey: 'polish.colRole', align: 'start', natural: 'asc', width: '14%' },
]

const LABEL_BY_COLUMN: Record<UserSort, MessageKey> = {
  name: 'polish.colName',
  email: 'polish.colEmail',
  salons: 'polish.colSalonsOwned',
  joined: 'polish.colJoined',
  role: 'polish.colRole',
}

export function AdminUserList({
  users,
  currentUserId,
  basePath,
  q,
  role,
  sort,
  dir,
}: AdminUserListProps) {
  const t = useT()

  if (users.length === 0) {
    return (
      <EmptyState
        title={t('admin.usersEmpty')}
        body={t('admin.noMatchBody')}
        className="bento py-16"
      />
    )
  }

  function headFor(column: UserSort, natural: SortDir) {
    const state: SortState = sort === column ? dir : 'none'
    const target = nextSort(column, sort, dir, natural)
    return {
      state,
      href: adminHref(basePath, { q, role, sort: column, dir: target }),
      hint: t(target === 'asc' ? 'polish.sortedAscending' : 'polish.sortedDescending', {
        column: t(LABEL_BY_COLUMN[column]),
      }),
    }
  }

  return (
    <>
      {/* ── phone and tablet: the cards ──────────────────────────────── */}
      <Stagger as="ul" className="flex flex-col gap-3 xl:hidden">
        {users.map((user) => (
          <AdminUserRow key={user.id} user={user} isSelf={user.id === currentUserId} />
        ))}
      </Stagger>

      {/* ── desktop: the console ─────────────────────────────────────── */}
      <div className="hidden xl:block">
        <AdminTable label={t('polish.tableUsers')}>
          <AdminTHead>
            {COLUMNS.map((column) => (
              <AdminSortTH
                key={column.key}
                label={t(column.labelKey)}
                align={column.align}
                width={column.width}
                {...headFor(column.key, column.natural)}
              />
            ))}
            <AdminTH align="start" width="15%">
              {t('polish.colPhone')}
            </AdminTH>
            <AdminTH align="end" width="8%">
              <span className="sr-only">{t('polish.colActions')}</span>
            </AdminTH>
          </AdminTHead>

          <AdminTBody>
            {users.map((user) => (
              <UserTableRow
                key={user.id}
                user={user}
                isSelf={user.id === currentUserId}
              />
            ))}
          </AdminTBody>
        </AdminTable>
      </div>
    </>
  )
}

/* ── one row of the console ─────────────────────────────────────────────── */

function UserTableRow({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const t = useT()

  return (
    <AdminTR>
      <AdminTD>
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-ink truncate font-medium">{user.name}</span>
          {isSelf ? (
            <span className="t-print border-line bg-mirror text-slate shrink-0 rounded-pill border px-2 py-0.5">
              {t('admin.you')}
            </span>
          ) : null}
        </span>
      </AdminTD>

      <AdminTD>
        <span className="t-meta text-slate block truncate">{user.email}</span>
      </AdminTD>

      <AdminTD
        align="end"
        numeric
        /* A zero here is real data, so it needs body contrast: `slate-soft` is
           2.8:1 on chalk, `slate` is 4.7:1. */
        className={user.salonCount > 0 ? 'text-ink' : 'text-slate'}
      >
        {user.salonCount}
      </AdminTD>

      <AdminTD>
        <span className="t-meta text-slate t-num block truncate">{user.joinedLabel}</span>
      </AdminTD>

      <AdminTD>
        <RoleTag role={user.role} />
      </AdminTD>

      <AdminTD>
        <span className="t-meta text-slate t-num block truncate">
          {user.phone ?? t('admin.noPhone')}
        </span>
      </AdminTD>

      {/* `px-2` so the 44px icon button fits the narrow actions column without
          overflowing it — `table-fixed` will not widen a cell to make room. */}
      <AdminTD align="end" className="px-2">
        <UserActions user={user} isSelf={isSelf} />
      </AdminTD>
    </AdminTR>
  )
}

export default AdminUserList
