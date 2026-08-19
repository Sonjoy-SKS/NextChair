'use client'

import { useMemo } from 'react'
import { Pressable } from '@/components/motion'
import type { Slot } from '@/lib/availability/types'
import type { MessageKey } from '@/lib/i18n'
import { useLocale } from '@/lib/i18n/client'
import { formatClock, minutesSinceLocalMidnight } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * Time pills grouped Morning / Afternoon / Evening (design-system §5.3).
 *
 * Grouping is not decoration: "is there anything after work" is the actual
 * question, and a flat list of 34 pills does not answer it. Times are `.t-num`
 * so 9:00 and 11:45 line up in the same column, and the pills sit on a fixed
 * grid rather than wrapping, so the columns stay columns.
 *
 * Every pill is a raised chalk tile with a hairline and a shadow — it reads as
 * something you press. The chosen one takes the brand gradient; the "nearest
 * still open" marker after a lost race takes a 2px enamel ring AND a dot, never
 * colour alone.
 */

export type SlotGridProps = {
  slots: Slot[]
  /** The salon's timezone — a slot is a wall-clock time at the shop, not here. */
  timezone: string
  /** Salon-local `YYYY-MM-DD` of the day being shown. */
  localDate: string
  selectedTime: string | null
  onSelect: (isoTime: string) => void
  /**
   * The nearest still-open time after someone else took the customer's slot.
   * Marked, never auto-selected — the app does not book a different time for you.
   */
  highlightTime?: string | null
}

type Band = { key: MessageKey; slots: Slot[] }

const AFTERNOON_MIN = 12 * 60
const EVENING_MIN = 17 * 60

export function SlotGrid({
  slots,
  timezone,
  localDate,
  selectedTime,
  onSelect,
  highlightTime,
}: SlotGridProps) {
  const { t, locale } = useLocale()

  const bands = useMemo<Band[]>(() => {
    const morning: Slot[] = []
    const afternoon: Slot[] = []
    const evening: Slot[] = []

    for (const slot of slots) {
      // Minutes past the salon's local midnight, so a shop open till 01:00
      // groups its 00:30 slot under Evening rather than Morning.
      const minutes = minutesSinceLocalMidnight(new Date(slot.time), localDate, timezone)
      if (minutes < AFTERNOON_MIN) morning.push(slot)
      else if (minutes < EVENING_MIN) afternoon.push(slot)
      else evening.push(slot)
    }

    const all: Band[] = [
      { key: 'book.morning', slots: morning },
      { key: 'book.afternoon', slots: afternoon },
      { key: 'book.evening', slots: evening },
    ]
    return all.filter((band) => band.slots.length > 0)
  }, [slots, localDate, timezone])

  return (
    <div className="flex flex-col gap-5">
      <p className="t-meta text-slate">{t('book.pickTimeHint')}</p>

      {bands.map((band) => (
        <section key={band.key} className="flex flex-col gap-2">
          <h3 className="t-print text-slate">{t(band.key)}</h3>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {band.slots.map((slot) => {
              const isSelected = slot.time === selectedTime
              const isNearest = !isSelected && slot.time === highlightTime

              return (
                <Pressable
                  key={slot.time}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelect(slot.time)}
                  className={cn(
                    'rounded-ticket t-num t-body relative inline-flex h-12 items-center justify-center border px-2 transition-colors duration-150',
                    isSelected
                      ? 'text-chalk border-transparent shadow-[var(--shadow-lift)]'
                      : isNearest
                        ? 'border-enamel bg-enamel-soft text-enamel-ink border-2'
                        : 'border-line bg-chalk text-ink hover:bg-mirror shadow-[var(--shadow-xs)]',
                  )}
                  style={isSelected ? { background: 'var(--gradient-brand)' } : undefined}
                >
                  {isNearest ? (
                    <span
                      aria-hidden
                      className="bg-enamel absolute top-1.5 right-1.5 block size-1.5 rounded-pill"
                    />
                  ) : null}
                  {formatClock(new Date(slot.time), timezone, locale)}
                </Pressable>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

export default SlotGrid
