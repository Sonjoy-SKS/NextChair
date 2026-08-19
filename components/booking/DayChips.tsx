'use client'

import { Pressable } from '@/components/motion'
import { useLocale } from '@/lib/i18n/client'
import { formatDayLabel } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * Seven day chips: Today, then dates (design-system §5.3). A horizontal rail
 * rather than a calendar — a calendar is four taps and a mental model, and
 * nobody books a haircut three weeks out.
 *
 * The selected chip takes the brand gradient and a real elevation, so which day
 * you are looking at survives a glance from arm's length.
 */

export type DayChipsProps = {
  /** Salon-local `YYYY-MM-DD`, ascending, first entry is today. */
  days: string[]
  selected: string
  onSelect: (localDate: string) => void
  timezone: string
}

export function DayChips({ days, selected, onSelect, timezone }: DayChipsProps) {
  const { t, locale } = useLocale()

  return (
    <div
      role="group"
      aria-label={t('book.step2')}
      /* The rail scrolls out of the page gutter on a phone. From `lg` the
         gutter is 32px, not 12px, so the negative margin has to go or the
         chips hang off the left of the column. */
      className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 py-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      {days.map((day, index) => {
        const isSelected = day === selected
        return (
          <Pressable
            key={day}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(day)}
            className={cn(
              'rounded-pill t-meta inline-flex h-12 shrink-0 items-center border px-5 whitespace-nowrap transition-colors duration-150',
              isSelected
                ? 'text-chalk border-transparent shadow-[var(--shadow-lift)]'
                : 'border-line bg-chalk text-ink hover:bg-mirror shadow-[var(--shadow-xs)]',
            )}
            style={isSelected ? { background: 'var(--gradient-brand)' } : undefined}
          >
            {index === 0 ? t('book.today') : formatDayLabel(day, timezone, locale)}
          </Pressable>
        )
      })}
    </div>
  )
}

export default DayChips
