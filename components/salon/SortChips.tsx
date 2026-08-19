'use client'

import { Coins, Map as MapIcon, Navigation, Timer } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Pressable } from '@/components/motion'
import type { NearbySort } from '@/lib/availability/types'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * `Soonest · Nearest · Cheapest · Map` — design-system §5.1.
 *
 * Soonest is the default because it is the product thesis: the customer is
 * asking how long until they walk out, not who is closest. The Map chip sits at
 * the end of the same rail because the map is a toggle, never the default view.
 *
 * The rail scrolls horizontally rather than wrapping, so the row keeps its
 * height at 360px and the list below never moves.
 *
 * Each chip is a real control rather than a word: raised chalk with a hairline
 * and a soft shadow when off, ink-gradient fill when on, and `<Pressable>` for
 * the press response (v2 §5). The icon does the work colour cannot — a selected
 * chip is legible in sunlight.
 */

export type BoardView = 'list' | 'map'

export type SortChipsProps = {
  sort: NearbySort
  onSortChange: (sort: NearbySort) => void
  view: BoardView
  onViewChange: (view: BoardView) => void
  className?: string
}

const SORTS: { value: NearbySort; key: MessageKey; icon: LucideIcon }[] = [
  { value: 'soonest', key: 'home.sortSoonest', icon: Timer },
  { value: 'nearest', key: 'home.sortNearest', icon: Navigation },
  { value: 'cheapest', key: 'home.sortCheapest', icon: Coins },
]

/** 44px tall — the customer tap-target floor (§8). */
const CHIP =
  'rounded-pill t-meta inline-flex h-11 shrink-0 items-center gap-2 border px-4 whitespace-nowrap transition-colors duration-150'

const OFF = 'border-line bg-chalk text-ink shadow-[var(--shadow-xs)] hover:bg-mirror'
const ON = 'border-transparent text-chalk shadow-[var(--shadow-lift)]'

/** The selected chip's fill. A composite value, so it cannot be a utility. */
const ON_STYLE = { background: 'var(--gradient-ink)' } as const

export function SortChips({
  sort,
  onSortChange,
  view,
  onViewChange,
  className,
}: SortChipsProps) {
  const t = useT()
  const onMap = view === 'map'

  return (
    <div
      role="group"
      aria-label={t('home.sortLabel')}
      className={cn(
        // The rail scrolls out of the page gutter on a phone. From `lg` it
        // lives inside a toolbar tile with its own padding, so the negative
        // margin has to go — left in, it punched the chips 12px into the
        // toolbar's border on every desktop width.
        'no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-1',
        'lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:py-0',
        className,
      )}
    >
      {SORTS.map(({ value, key, icon: Icon }) => {
        const selected = sort === value
        return (
          <Pressable
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => onSortChange(value)}
            className={cn(CHIP, selected ? ON : OFF)}
            style={selected ? ON_STYLE : undefined}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {t(key)}
          </Pressable>
        )
      })}

      <span aria-hidden="true" className="bg-line my-2 w-px shrink-0 lg:my-1.5" />

      <Pressable
        type="button"
        aria-pressed={onMap}
        onClick={() => onViewChange(onMap ? 'list' : 'map')}
        className={cn(CHIP, onMap ? ON : OFF)}
        style={onMap ? ON_STYLE : undefined}
      >
        <MapIcon className="size-4 shrink-0" aria-hidden />
        {onMap ? t('home.list') : t('home.map')}
      </Pressable>
    </div>
  )
}

export default SortChips
