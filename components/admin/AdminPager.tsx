import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getT } from '@/lib/i18n/server'
import { ADMIN_PAGE_SIZE } from '@/lib/validation/admin'
import { adminHref, type SortDir } from './adminHref'
import { cn } from '@/lib/utils'

/**
 * Where you are in the result set, and how to move.
 *
 * Two pieces, because a console needs the answer in two places: the range
 * summary sits directly above the table so you know what you are looking at
 * before you read it, and the pager sits under it so you do not have to scroll
 * back up to turn the page.
 *
 * Both are Server Components built from plain links, so paging survives a dead
 * JS bundle, every page of the queue has its own URL, and the list screens ship
 * no JS at all for their own pagination.
 */

export type AdminPagerProps = {
  basePath: string
  page: number
  pages: number
  q: string
  status?: string | null
  role?: string | null
  sort?: string | null
  dir?: SortDir
  /** Total matching rows, for the "showing 21–40 of 63" line. */
  total?: number
}

/* ── the range summary ──────────────────────────────────────────────────── */

/**
 * Renders even on a single page: "Showing 1–7 of 7" is the caption that tells
 * an admin the filter did what they asked, and its absence is what makes a
 * short list feel like it might be truncated.
 */
export async function AdminResultBar({
  page,
  pages,
  total = 0,
  className,
}: {
  page: number
  pages: number
  total?: number
  className?: string
}) {
  const t = await getT()

  if (total <= 0) return null

  const from = (page - 1) * ADMIN_PAGE_SIZE + 1
  const to = Math.min(total, page * ADMIN_PAGE_SIZE)

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2', className)}>
      <p className="t-meta text-slate t-num" data-live>
        {from > total
          ? t('polish.showingNone')
          : t('polish.showing', { from, to, total })}
      </p>
      {pages > 1 ? (
        <p className="t-meta text-slate t-num" data-live>
          {t('admin.pageOf', { page, pages })}
        </p>
      ) : null}
    </div>
  )
}

/* ── previous / next ────────────────────────────────────────────────────── */

export async function AdminPager({
  basePath,
  page,
  pages,
  q,
  status = null,
  role = null,
  sort = null,
  dir = 'asc',
}: AdminPagerProps) {
  const t = await getT()
  if (pages <= 1) return null

  const hrefFor = (target: number) =>
    adminHref(basePath, { q, status, role, page: target, sort, dir })

  const linkClass =
    't-meta border-line bg-chalk text-ink hover:border-slate-soft hover:bg-mirror inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-card)] border px-4 transition-colors duration-[var(--duration-fast)]'
  const deadClass =
    't-meta border-line bg-mirror text-slate-soft inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-card)] border px-4'

  return (
    <nav
      aria-label={t('polish.pagination')}
      className="flex items-center justify-between gap-3 pt-1"
    >
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={linkClass}>
          <ChevronLeft className="size-4" aria-hidden />
          {t('admin.prevPage')}
        </Link>
      ) : (
        <span aria-disabled="true" className={deadClass}>
          <ChevronLeft className="size-4" aria-hidden />
          {t('admin.prevPage')}
        </span>
      )}

      <p className="t-meta text-slate t-num" data-live>
        {t('admin.pageOf', { page, pages })}
      </p>

      {page < pages ? (
        <Link href={hrefFor(page + 1)} rel="next" className={linkClass}>
          {t('admin.nextPage')}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span aria-disabled="true" className={deadClass}>
          {t('admin.nextPage')}
          <ChevronRight className="size-4" aria-hidden />
        </span>
      )}
    </nav>
  )
}

export default AdminPager
