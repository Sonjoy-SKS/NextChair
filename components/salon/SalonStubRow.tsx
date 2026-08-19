'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Scissors, Star } from 'lucide-react'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { WaitBadge } from '@/components/ticket/WaitBadge'
import { LiftCard } from '@/components/motion'
import { buttonVariants } from '@/components/ui/button'
import type { NearbySalon } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { formatDistance } from '@/lib/utils/geo'
import { formatMoney } from '@/lib/utils/money'
import { cn } from '@/lib/utils'

/**
 * One salon on the wait board (design-system §5.1, surface treatment from v2).
 *
 * The wait number is the largest thing here and everything else is meta — the
 * salon name is `.t-h2` precisely so it cannot compete with `.t-wait`.
 *
 * TWO LAYOUTS, ONE TREE:
 *
 *   layout="row"   the compact phone row. 64px cover thumbnail beside the name.
 *   layout="card"  the same row below `md`, and a proper card from `md` up:
 *                  the cover becomes a 16:9 banner across the top and the card
 *                  stretches to fill its grid cell. Nothing is duplicated and
 *                  nothing is chosen in JS, so there is no hydration fork.
 *
 * The cover sits on a brand-gradient plate, so a slow image never flashes white
 * and a salon with no cover still reads as a place rather than as a hole in the
 * layout (v2 §6). Both shapes are real aspect boxes, so the row's height is
 * known before the image decodes.
 *
 * The stale case is the important one. When the owner has not touched the app in
 * 90 minutes we do not have a number we can stand behind, so `WaitBadge` prints
 * "Last seen 2h ago" in dashed slate and the booking button is replaced by
 * "Call shop" on a `tel:` link. Lying about a wait time once loses the customer
 * forever; sending them to the phone costs one tap.
 */

export type SalonStubLayout = 'row' | 'card'

export type SalonStubRowProps = {
  salon: NearbySalon
  /** The board supplies its own `li`, so the card itself is a `div` by default. */
  as?: 'li' | 'div' | 'article'
  /** `card` promotes the cover to a banner from `md` up. Default `row`. */
  layout?: SalonStubLayout
  className?: string
}

/** `+880 17-1234 5678` → `+8801712345678`. Android dials the second one. */
function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

export function SalonStubRow({
  salon,
  as = 'div',
  layout = 'row',
  className,
}: SalonStubRowProps) {
  const { t, n, locale } = useLocale()
  const { live } = salon

  const isCard = layout === 'card'
  const isStale = live.confidence === 'stale'
  const isOpen = live.isOpen
  const isFree = isOpen && !isStale && live.freeChairs > 0

  const distance = formatDistance(salon.distanceM, locale)
  const place = salon.area ? `${salon.area} · ${distance}` : distance

  const price =
    salon.fromPriceMinor === null
      ? t('home.noPrice')
      : t('home.fromPrice', { price: formatMoney(salon.fromPriceMinor, locale) })

  // Chair counts and queue lengths are live numbers too: if the live status is
  // stale or the shop is shut, they get the same silence the wait time gets.
  const showCounts = isOpen && !isStale
  const rating = salon.ratingCount > 0 ? salon.ratingAvg : null

  const detailsHref = `/salon/${salon.slug}`
  const bookHref = `${detailsHref}/book`

  const secondaryLink = (
    <Link href={detailsHref} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
      {t('home.details')}
    </Link>
  )

  return (
    <LiftCard as={as} className={cn('h-full', className)}>
      <SerialTicket
        variant="stub"
        as="div"
        className={cn('flex h-full flex-col gap-3', !isOpen && 'opacity-90')}
      >
        <div className={cn('flex items-start gap-3', isCard && 'md:flex-col md:gap-2.5')}>
          {/* Gradient plate first, image on top — no white flash on a slow 3G
              connection, and no empty box when a salon has no cover. Both
              shapes are aspect boxes, so the layout is settled before the
              bytes arrive. */}
          <span
            className={cn(
              'rounded-ticket relative block size-16 shrink-0 overflow-hidden shadow-[var(--shadow-xs)]',
              // `h-auto`, not `size-auto`: both halves of the override are then
              // explicit and neither depends on the order Tailwind happens to
              // emit `size-*` and `w-*` in.
              isCard && 'md:rounded-card md:aspect-[16/9] md:h-auto md:w-full',
            )}
            style={{ background: 'var(--gradient-brand)' }}
          >
            {salon.coverImageUrl ? (
              <Image
                src={salon.coverImageUrl}
                alt=""
                fill
                sizes={
                  isCard
                    ? '(min-width: 1280px) 22rem, (min-width: 768px) 44vw, 64px'
                    : '64px'
                }
                className="object-cover"
              />
            ) : (
              <span className="text-chalk grid h-full place-items-center" aria-hidden>
                <Scissors className={cn('size-5', isCard && 'md:size-8')} />
              </span>
            )}
          </span>

          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h3 className="t-h2 text-ink truncate">{salon.name}</h3>
            <span className="t-meta text-slate truncate" data-live>
              {place}
            </span>
            {rating !== null ? (
              <span className="t-meta text-slate flex items-center gap-1">
                <Star className="text-amber size-3.5 fill-current" aria-hidden />
                <span className="t-num text-ink">{n(rating.toFixed(1))}</span>
                <span className="truncate">
                  {t('salon.reviewCount', { n: n(salon.ratingCount) })}
                </span>
              </span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <WaitBadge status={live} size="lg" className="shrink-0" />

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {/* Both count lines render whenever the status is live, even when
                the queue is empty. A line that appears the moment somebody
                joins would grow the card on a poll, and every card below it
                would jump. "Nobody waiting" is also the more useful fact. */}
            {showCounts ? (
              <>
                <span className="t-meta text-ink" data-live>
                  {t('status.chairsOpen', {
                    n: n(live.freeChairs),
                    m: n(live.totalChairs),
                  })}
                </span>
                <span className="t-meta text-slate" data-live>
                  {live.queueLength > 0
                    ? t('status.waiting', { n: n(live.queueLength) })
                    : t('status.noneWaiting')}
                </span>
              </>
            ) : null}

            <span className="t-meta text-slate">{price}</span>
          </div>
        </div>

        {/* `mt-auto` is what makes a grid of cards line their buttons up: the
            action strip is pushed to the bottom of whichever card is tallest. */}
        <div className="border-line-soft mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          {isStale && salon.phone ? (
            <>
              {secondaryLink}
              <a
                href={telHref(salon.phone)}
                className={buttonVariants({ variant: 'primary', size: 'md' })}
              >
                {t('ticket.callShop')}
              </a>
            </>
          ) : isStale || !isOpen ? (
            secondaryLink
          ) : (
            <>
              {secondaryLink}
              <Link
                href={bookHref}
                className={buttonVariants({ variant: 'primary', size: 'md' })}
              >
                {isFree ? t('home.bookNow') : t('home.joinQueue')}
              </Link>
            </>
          )}
        </div>
      </SerialTicket>
    </LiftCard>
  )
}

export default SalonStubRow
