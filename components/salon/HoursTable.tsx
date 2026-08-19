'use client'

import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { formatWallClock } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * Seven rows, today in ink and the rest in slate. Times are `.t-num` so the two
 * columns line up — a wonky hours table reads as a wonky shop.
 */

export type HoursRow = {
  /** 0 = Sunday … 6 = Saturday, matching `salon_hours.weekday`. */
  weekday: number
  opensAt: string
  closesAt: string
  isClosed: boolean
}

export type HoursTableProps = {
  hours: HoursRow[]
  /** Today in the SALON's timezone, not the device's. */
  todayWeekday: number
}

const DAY_KEYS: MessageKey[] = [
  'hours.sun',
  'hours.mon',
  'hours.tue',
  'hours.wed',
  'hours.thu',
  'hours.fri',
  'hours.sat',
]

export function HoursTable({ hours, todayWeekday }: HoursTableProps) {
  const { t, locale } = useLocale()

  // Monday first: how a shop's week is actually written down.
  const order = [1, 2, 3, 4, 5, 6, 0]

  return (
    <dl className="flex flex-col">
      {order.map((weekday) => {
        const row = hours.find((h) => h.weekday === weekday)
        const isToday = weekday === todayWeekday
        const closed = !row || row.isClosed

        return (
          <div
            key={weekday}
            className={cn(
              'border-line flex min-h-11 items-center justify-between gap-3 border-b py-2 last:border-b-0',
              isToday && 'font-medium',
            )}
          >
            <dt className={cn('t-body', isToday ? 'text-ink' : 'text-slate')}>
              {t(DAY_KEYS[weekday])}
            </dt>
            <dd
              className={cn(
                't-meta',
                closed ? 'text-slate' : 't-num',
                isToday && !closed ? 'text-ink' : 'text-slate',
              )}
            >
              {closed
                ? t('hours.closed')
                : `${formatWallClock(row.opensAt, locale)} – ${formatWallClock(row.closesAt, locale)}`}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

export default HoursTable
