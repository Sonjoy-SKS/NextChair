'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SalonStubRow } from './SalonStubRow'
import { Collapse } from '@/components/motion'
import type { NearbySalon } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * "Closed now (4)" — collapsed, at the bottom, NEVER interleaved (§5.1, §6.4).
 *
 * A shut salon three doors away is not an answer to "where can I sit soonest",
 * and mixing it into the ranked list makes the customer re-read every row to
 * find the ones they can actually walk into. It stays available — a shop that
 * opens at 4pm is worth knowing about — just out of the way.
 *
 * `<Collapse>` is the one sanctioned place the transform/opacity rule is broken
 * (v2 §5): there is no way to reveal a container of unknown height otherwise,
 * and it only ever runs on an explicit tap, so it never competes with scrolling.
 */

export type ClosedGroupProps = {
  salons: NearbySalon[]
  className?: string
}

export function ClosedGroup({ salons, className }: ClosedGroupProps) {
  const { t, n } = useLocale()
  const [open, setOpen] = useState(false)
  const listId = useId()

  if (salons.length === 0) return null

  return (
    <section className={cn('flex flex-col gap-3 pt-1', className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="border-line bg-chalk text-ink hover:bg-mirror rounded-card flex min-h-12 w-full items-center gap-3 border px-4 py-2 shadow-[var(--shadow-xs)] transition-colors duration-150"
      >
        <span className="t-h2 min-w-0 flex-1 text-left" data-live>
          {t('home.closedGroup', { n: n(salons.length) })}
        </span>
        <span className="t-print text-slate shrink-0">
          {open ? t('home.hideClosed') : t('home.showClosed')}
        </span>
        <ChevronDown
          className={cn(
            'text-slate size-4 shrink-0 transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {/* The wrapper, not the list, carries the id: `Collapse` unmounts its
          children when shut, and `aria-controls` must never dangle. */}
      <div id={listId}>
        <Collapse open={open}>
          {/* Same grid as the open board above it, so opening the group does
              not change the shape of the page — one column on a phone, cards
              from `md` up. */}
          {/* `grid-cols-1` for the same reason as the open board above: the
              implicit `auto` column is sized by a nowrap salon name and takes
              the page sideways at 360px. See `WaitBoard`. */}
          <ul className="grid grid-cols-1 gap-3 pb-1 md:grid-cols-2 xl:grid-cols-3">
            {salons.map((salon) => (
              <li key={salon.id} className="h-full">
                <SalonStubRow salon={salon} layout="card" />
              </li>
            ))}
          </ul>
        </Collapse>
      </div>
    </section>
  )
}

export default ClosedGroup
