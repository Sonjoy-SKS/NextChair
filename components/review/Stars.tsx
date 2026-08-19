'use client'

import { Star } from 'lucide-react'
import { useLocale } from '@/lib/i18n/client'
import { RATING_VALUES } from '@/lib/validation/review'
import { cn } from '@/lib/utils'

/**
 * A 1–5 rating input built out of real radio inputs, so the browser gives us
 * the whole keyboard contract for free: Tab reaches the group, arrow keys move
 * inside it, Space selects.
 *
 * Status is never colour alone (design-system §2). A filled star reads as a
 * shape next to an outline, and the count is spelled out beside the row —
 * `review.stars` → "3 of 5" — so a colour-blind reader, a cracked screen and a
 * screen reader all get the same answer.
 *
 * Each star is a 44px tap target (§8), which is why the icon is smaller than
 * the label it sits in.
 */

export type StarsProps = {
  /** Radio group name. Must be unique among the forms on the page. */
  name: string
  /** 0 means nothing picked yet. */
  value: number
  onChange: (rating: number) => void
  disabled?: boolean
  /** Already translated — what this group is asking. */
  legend: string
  className?: string
}

export function Stars({ name, value, onChange, disabled, legend, className }: StarsProps) {
  const { t, n } = useLocale()

  return (
    <fieldset disabled={disabled} className={cn('flex flex-col gap-1', className)}>
      <legend className="t-meta text-slate mb-1">{legend}</legend>

      <div className="flex flex-wrap items-center gap-1">
        <div className="flex items-center">
          {RATING_VALUES.map((rating) => {
            const lit = rating <= value

            return (
              <label
                key={rating}
                className="relative inline-flex size-11 cursor-pointer items-center justify-center"
              >
                <input
                  type="radio"
                  name={name}
                  value={rating}
                  checked={value === rating}
                  onChange={() => onChange(rating)}
                  aria-label={t('review.stars', { n: n(rating) })}
                  className="peer sr-only"
                />
                <Star
                  aria-hidden="true"
                  className={cn(
                    'size-6 transition-colors duration-150',
                    lit ? 'fill-amber text-amber' : 'fill-transparent text-slate',
                  )}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1 rounded-[var(--radius-card)] peer-focus-visible:outline-2 peer-focus-visible:outline-ink peer-focus-visible:outline-offset-2"
                />
              </label>
            )
          })}
        </div>

        {/* The same fact as the fill, in words. */}
        <span className="t-meta text-ink" data-live>
          {t('review.stars', { n: n(value) })}
        </span>
      </div>
    </fieldset>
  )
}

export default Stars
