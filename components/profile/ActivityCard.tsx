'use client'

import Link from 'next/link'
import { Activity, CalendarClock, Scissors, Star, Store, Wallet } from 'lucide-react'
import { Stagger, StaggerItem } from '@/components/motion'
import { Button } from '@/components/ui/button'
import { RecentVisits, type RecentVisit } from './RecentVisits'
import { Section } from './Section'
import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * What this account has actually done, and the stubs to prove it.
 *
 * Every number here comes from a row that exists: `appointments` filtered by
 * `customer_id`, and `reviews` filtered the same way. Two aggregate queries on
 * the page, both on an existing index — never a count per tile, and never a
 * number the screen made up to look busy.
 *
 * Spent is the sum of `total_minor` over COMPLETED visits only, formatted on
 * the server through `lib/utils/money.ts`. A booking that was cancelled cost
 * nobody anything, and a pending one has not happened yet.
 *
 * The visits tile is the one tile that carries a brand fill. It is the number
 * a person would actually be pleased to see, and the rest of the grid stays
 * quiet so that one thing on this card is louder than the others.
 */

export type ProfileActivity = {
  bookings: number
  completed: number
  upcoming: number
  salons: number
  reviews: number
  /** Already formatted, e.g. `৳1,250`. Money is minor units in the DB. */
  spent: string
}

export type ActivityCardProps = {
  activity: ProfileActivity
  /** The last few finished visits, newest first. May be empty. */
  recent: RecentVisit[]
  stagger?: string
}

type Tile = {
  key: MessageKey
  icon: React.ReactNode
  /** Numeric tiles get localised digits; `spent` arrives pre-formatted. */
  value: number | string
  emphasis?: boolean
}

export function ActivityCard({ activity, recent, stagger }: ActivityCardProps) {
  const { t, n } = useLocale()

  const isEmpty = activity.bookings === 0

  const tiles: Tile[] = [
    {
      key: 'profile.statVisits',
      icon: <Scissors aria-hidden="true" />,
      value: activity.completed,
      emphasis: true,
    },
    {
      key: 'profile.statBookings',
      icon: <CalendarClock aria-hidden="true" />,
      value: activity.bookings,
    },
    {
      key: 'profile.statUpcoming',
      icon: <Activity aria-hidden="true" />,
      value: activity.upcoming,
    },
    {
      key: 'profile.statSalons',
      icon: <Store aria-hidden="true" />,
      value: activity.salons,
    },
    {
      key: 'profile.statReviews',
      icon: <Star aria-hidden="true" />,
      value: activity.reviews,
    },
    {
      key: 'profile.statSpent',
      icon: <Wallet aria-hidden="true" />,
      value: activity.spent,
    },
  ]

  return (
    <Section
      title={t('profile.activityV2')}
      lead={t('profile.activityLeadV2')}
      icon={<Activity aria-hidden="true" />}
      stagger={stagger}
    >
      {isEmpty ? (
        /* The empty state is a real screen, not a blank card: nothing has
           happened yet, and the only useful thing to offer is the board. */
        <div className="bg-mirror rounded-card flex flex-col items-start gap-3 p-4">
          <p className="t-body text-slate">{t('profile.activityEmpty')}</p>
          <Button render={<Link href="/home">{t('profile.findChair')}</Link>} />
        </div>
      ) : (
        <>
          <Stagger className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" step={0.05}>
            {tiles.map((tile) => (
              <StaggerItem
                key={tile.key}
                className={cn(
                  'rounded-card flex min-h-20 flex-col justify-between gap-1 border p-3',
                  tile.emphasis
                    ? 'border-enamel/25 bg-enamel-soft'
                    : 'border-line-soft bg-mirror',
                )}
              >
                <span
                  className={cn(
                    'flex items-center gap-1.5 [&_svg]:size-3.5',
                    tile.emphasis ? 'text-enamel-ink' : 'text-slate',
                  )}
                >
                  {tile.icon}
                  <span className="t-print truncate">{t(tile.key)}</span>
                </span>
                <span
                  className={cn(
                    't-num leading-none',
                    tile.emphasis ? 'text-enamel-ink text-2xl' : 'text-ink text-xl',
                  )}
                >
                  {typeof tile.value === 'number' ? n(tile.value) : tile.value}
                </span>
              </StaggerItem>
            ))}
          </Stagger>

          <RecentVisits visits={recent} />
        </>
      )}
    </Section>
  )
}

export default ActivityCard
