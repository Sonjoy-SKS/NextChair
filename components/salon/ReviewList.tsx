'use client'

import { Star } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { useLocale } from '@/lib/i18n/client'
import { formatDayLabel } from '@/lib/utils/time'

/**
 * Reviews are quiet by design: this page's job is "how soon can I sit down",
 * and a wall of stars competes with the one number that matters. Five most
 * recent, no filters, no sort.
 */

export type ReviewItem = {
  id: string
  customerName: string
  rating: number
  comment: string | null
  /** Salon-local `YYYY-MM-DD`. */
  localDate: string
}

export type ReviewListProps = {
  reviews: ReviewItem[]
  timezone: string
}

export function ReviewList({ reviews, timezone }: ReviewListProps) {
  const { t, n, locale } = useLocale()

  if (reviews.length === 0) {
    return <EmptyState title={t('salon.noReviews')} />
  }

  return (
    <ul className="flex flex-col gap-4">
      {reviews.map((review) => (
        <li key={review.id} className="border-line flex flex-col gap-1 border-b pb-4 last:border-b-0">
          {/* The three cells are sized explicitly: the rail and the date never
              shrink, and only the name — which is arbitrary user text — is
              allowed to be cut. Without `min-w-0` a long name pushed the date
              off the right edge of a 360px screen. */}
          <div className="flex items-center gap-2">
            <span
              className="flex shrink-0 items-center gap-0.5"
              aria-label={t('review.stars', { n: n(review.rating) })}
            >
              {[1, 2, 3, 4, 5].map((step) => (
                <Star
                  key={step}
                  aria-hidden
                  className={
                    // An unlit star was `line` — 1.3:1 on chalk, so the "out of
                    // five" half of the rating was invisible and only the filled
                    // stars read. `slate` is 4.7:1 and matches `Stars.tsx`.
                    step <= review.rating
                      ? 'text-amber size-3.5 fill-current'
                      : 'text-slate size-3.5'
                  }
                />
              ))}
            </span>
            <span className="t-meta text-ink min-w-0 truncate">{review.customerName}</span>
            <span className="t-meta text-slate ml-auto shrink-0">
              {formatDayLabel(review.localDate, timezone, locale)}
            </span>
          </div>

          {review.comment ? <p className="t-body text-ink">{review.comment}</p> : null}
        </li>
      ))}
    </ul>
  )
}

export default ReviewList
