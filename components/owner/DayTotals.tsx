'use client'

import { CountUp } from '@/components/motion'
import { useT } from '@/lib/i18n/client'
import type { BoardTotals } from '@/lib/owner/board'
import { formatMoney } from '@/lib/utils/money'
import { formatDayLabel } from '@/lib/utils/time'

/**
 * `Mon 17 Aug · 6 done · ৳1,840` — the one line of accounting the board gets
 * (design-system §5.5), now with the two numbers big enough to read across the
 * shop and counted up when they move (v2 §5: "any number that changes").
 *
 * `CountUp` ramps and lands; it never springs. A total that overshoots to ৳1,900
 * for two frames is money the shop did not take, and the owner is reading this
 * to decide whether the day was good.
 *
 * Money is integer minor units everywhere and is formatted here, at the edge,
 * and nowhere else. Digits stay Latin: this is the owner's working screen.
 *
 * Dark-only by design — it lives in the board header and nowhere else.
 */

const OWNER_DIGITS = 'en' as const

export type DayTotalsProps = {
  localDate: string
  timezone: string
  totals: BoardTotals
}

export function DayTotals({ localDate, timezone, totals }: DayTotalsProps) {
  const t = useT()

  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
      <span className="t-print text-mirror tabular">
        {formatDayLabel(localDate, timezone, OWNER_DIGITS)}
      </span>

      <Total
        value={totals.done}
        label={t('owner.boardDone')}
        format={(n) => String(n)}
        accent={false}
      />
      <Total
        value={totals.moneyMinor}
        label={t('owner.boardTaken')}
        format={(n) => formatMoney(n, OWNER_DIGITS)}
        accent
      />
    </div>
  )
}

/**
 * ⚠ The invisible twin is not decoration — it is what stops the header
 * twitching on every poll. `CountUp` renders the intermediate frames of the
 * ramp, and `৳990 → ৳1,010` grows a comma and a digit halfway through, so the
 * label beside it used to slide left and right for the whole 680 ms. Stacking
 * the final value under the animating one in a single grid cell reserves the
 * width up front; nothing moves while the number lands.
 */
function Total({
  value,
  label,
  format,
  accent,
}: {
  value: number
  label: string
  format: (n: number) => string
  accent: boolean
}) {
  const tone = accent ? 'text-enamel-lift' : 'text-chalk'

  return (
    <span className="flex items-baseline gap-1.5">
      <span className={`t-num grid text-lg ${tone}`}>
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {format(value)}
        </span>
        <CountUp value={value} format={format} className="col-start-1 row-start-1" />
      </span>
      <span className="t-print text-mirror">{label}</span>
    </span>
  )
}

export default DayTotals
