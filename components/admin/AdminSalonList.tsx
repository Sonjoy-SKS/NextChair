'use client'

import Link from 'next/link'
import { ChevronRight, MapPin, MapPinOff, TriangleAlert } from 'lucide-react'
import { Stagger } from '@/components/motion'
import { EmptyState } from '@/components/common/EmptyState'
import { AdminSalonRow, type AdminSalon } from './AdminSalonRow'
import { SalonStatusPill } from './SalonStatusPill'
import { STATUS_LABEL_KEY } from './statusLabels'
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
import { adminHref, nextSort, type SalonSort, type SortDir } from './adminHref'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { SalonStatus } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * One list, two shapes.
 *
 * From `xl` up this is a real data table: fixed columns, tabular counts,
 * sortable heads. That is the shape moderation actually wants — you scan the
 * Chairs column, not twenty cards. Below `xl` the same rows render as the
 * touch-sized cards, because a six-column table on a 360px phone is either a
 * horizontal scroll or a lie about what fits.
 *
 * Both are rendered and one is hidden with `display:none`, which takes the
 * hidden copy out of the accessibility tree and out of the tab order as well —
 * so a keyboard user tabs through exactly one list, whichever one they can see.
 *
 * The stagger is capped by the page size upstream; beyond about eight rows the
 * last one arrives late enough to read as broken (design-system v2 §5).
 */

export type AdminSalonListProps = {
  salons: AdminSalon[]
  /** Everything the sort links have to carry forward. */
  basePath: string
  q: string
  status: SalonStatus | null
  sort: SalonSort | null
  dir: SortDir
}

/** `table-fixed` needs these plus the two unsorted heads to add up to 100%. */
const COLUMNS: ReadonlyArray<{
  key: SalonSort
  labelKey: MessageKey
  align: 'start' | 'end'
  natural: SortDir
  width: string
}> = [
  { key: 'name', labelKey: 'polish.colSalon', align: 'start', natural: 'asc', width: '25%' },
  { key: 'owner', labelKey: 'polish.colOwner', align: 'start', natural: 'asc', width: '22%' },
  { key: 'services', labelKey: 'polish.colServices', align: 'end', natural: 'desc', width: '9%' },
  { key: 'chairs', labelKey: 'polish.colChairs', align: 'end', natural: 'desc', width: '9%' },
]

const LABEL_BY_COLUMN: Record<SalonSort, MessageKey> = {
  name: 'polish.colSalon',
  owner: 'polish.colOwner',
  services: 'polish.colServices',
  chairs: 'polish.colChairs',
  status: 'polish.colStatus',
}

export function AdminSalonList({
  salons,
  basePath,
  q,
  status,
  sort,
  dir,
}: AdminSalonListProps) {
  const t = useT()

  if (salons.length === 0) {
    return (
      <EmptyState
        title={t('admin.noMatch')}
        body={t('admin.noMatchBody')}
        className="bento py-16"
      />
    )
  }

  function headFor(column: SalonSort, natural: SortDir) {
    const state: SortState = sort === column ? dir : 'none'
    const target = nextSort(column, sort, dir, natural)
    return {
      state,
      // Sorting always returns to page 1 — page 4 of the old order is a
      // different set of rows in the new one.
      href: adminHref(basePath, { q, status, sort: column, dir: target }),
      hint: t(target === 'asc' ? 'polish.sortedAscending' : 'polish.sortedDescending', {
        column: t(LABEL_BY_COLUMN[column]),
      }),
    }
  }

  return (
    <>
      {/* ── phone and tablet: the cards ──────────────────────────────── */}
      <Stagger as="ul" className="flex flex-col gap-3 xl:hidden">
        {salons.map((salon) => (
          <AdminSalonRow key={salon.id} salon={salon} />
        ))}
      </Stagger>

      {/* ── desktop: the console ─────────────────────────────────────── */}
      <div className="hidden xl:block">
        <AdminTable label={t('polish.tableSalons')}>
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
            <AdminTH align="start" width="12%">
              {t('polish.colPin')}
            </AdminTH>
            <AdminSortTH
              label={t('polish.colStatus')}
              align="start"
              width="15%"
              {...headFor('status', 'asc')}
            />
            <AdminTH align="end" width="8%">
              <span className="sr-only">{t('polish.colActions')}</span>
            </AdminTH>
          </AdminTHead>

          <AdminTBody>
            {salons.map((salon) => (
              <SalonTableRow key={salon.id} salon={salon} />
            ))}
          </AdminTBody>
        </AdminTable>
      </div>
    </>
  )
}

/* ── one row of the console ─────────────────────────────────────────────── */

function SalonTableRow({ salon }: { salon: AdminSalon }) {
  const t = useT()

  const incomplete = salon.serviceCount === 0 || salon.staffCount === 0 || !salon.hasPin
  const place = [salon.area, salon.city].filter(Boolean).join(', ')

  return (
    <AdminTR>
      <AdminTD>
        <Link
          href={`/admin/salons/${salon.id}`}
          aria-label={t('admin.openSalon', { name: salon.name })}
          className="hover:text-enamel-ink flex min-w-0 flex-col gap-0.5 rounded-[var(--radius-field)] transition-colors duration-[var(--duration-fast)]"
        >
          <span className="text-ink flex items-center gap-1.5 font-medium">
            <span className="truncate">{salon.name}</span>
            {incomplete ? (
              // `role="img"` is what makes the `aria-label` on a bare <svg>
              // actually reach the accessibility tree — without it the element
              // maps to a generic and the label is dropped, so the "incomplete"
              // warning existed only for sighted readers.
              <TriangleAlert
                role="img"
                className="text-amber-ink size-3.5 shrink-0"
                aria-label={t('admin.checkMissing')}
              />
            ) : null}
          </span>
          {place ? <span className="t-meta text-slate truncate">{place}</span> : null}
        </Link>
      </AdminTD>

      <AdminTD>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="t-meta text-ink truncate">{salon.ownerName}</span>
          <span className="t-meta text-slate truncate">{salon.ownerEmail}</span>
        </span>
      </AdminTD>

      <AdminTD align="end" numeric className={countTone(salon.serviceCount)}>
        {salon.serviceCount}
      </AdminTD>

      <AdminTD align="end" numeric className={countTone(salon.staffCount)}>
        {salon.staffCount}
      </AdminTD>

      <AdminTD>
        <span
          className={cn(
            't-meta inline-flex items-center gap-1.5',
            salon.hasPin ? 'text-slate' : 'text-amber-ink',
          )}
        >
          {salon.hasPin ? (
            <MapPin className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <MapPinOff className="size-3.5 shrink-0" aria-hidden />
          )}
          {t(salon.hasPin ? 'polish.pinDropped' : 'admin.checkMissing')}
        </span>
      </AdminTD>

      <AdminTD>
        <SalonStatusPill
          status={salon.status}
          label={t(STATUS_LABEL_KEY[salon.status])}
        />
      </AdminTD>

      <AdminTD align="end" className="px-2">
        {/*
         * A second link to the same place, so the row has the affordance a row
         * is expected to have. `tabIndex={-1}` keeps it out of the tab order —
         * the name above is the one real stop, and two stops per row would
         * double the length of the keyboard walk for no new destination.
         * 44px even so: it is still something a hand lands on.
         */}
        <Link
          href={`/admin/salons/${salon.id}`}
          tabIndex={-1}
          aria-hidden="true"
          className="text-slate hover:text-enamel-ink hover:bg-mirror-deep -my-1.5 inline-flex size-11 items-center justify-center rounded-[var(--radius-field)] transition-colors duration-[var(--duration-fast)]"
        >
          <ChevronRight className="size-5" />
        </Link>
      </AdminTD>
    </AdminTR>
  )
}

/** A zero in a count column is the fact that decides the salon cannot go live. */
function countTone(value: number): string {
  return value === 0 ? 'text-amber-ink font-semibold' : 'text-ink'
}

export default AdminSalonList
