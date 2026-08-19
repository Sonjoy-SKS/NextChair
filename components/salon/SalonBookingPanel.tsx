'use client'

import Link from 'next/link'
import { NowServing } from '@/components/ticket/NowServing'
import { WaitBadge } from '@/components/ticket/WaitBadge'
import { useSalonLive } from './useSalonLive'
import type { ServiceOption } from './ServicePicker'
import { buttonVariants } from '@/components/ui/button'
import type { LiveStatus } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { formatMoney } from '@/lib/utils/money'
import { cn } from '@/lib/utils'

/**
 * The desktop half of the salon page: everything the customer is deciding,
 * pinned in one place while they scroll the menu, the hours and the reviews.
 *
 * On a phone this job is done by the floating total bar at the bottom of
 * `ServicePicker` — a panel would eat half a 360px screen. From `lg` the total
 * bar hides and this takes over, because on a monitor the running total ends up
 * a thousand pixels away from the service you just ticked.
 *
 * It shares one poll with `SalonHeader` through `useSalonLive`, and it is the
 * only `NowServing` on screen at this width, so the flip and its `aria-live`
 * region stay singular.
 */

export type SalonBookingPanelProps = {
  salonId: string
  initialLive: LiveStatus
  services: ServiceOption[]
  selectedIds: string[]
  /** `/salon/[slug]/book`. `?services=` is appended from the live selection. */
  bookHref: string
  className?: string
}

export function SalonBookingPanel({
  salonId,
  initialLive,
  services,
  selectedIds,
  bookHref,
  className,
}: SalonBookingPanelProps) {
  const { t, n, locale } = useLocale()
  const live = useSalonLive(salonId, initialLive)

  const chosen = services.filter((service) => selectedIds.includes(service.id))
  const totalMinor = chosen.reduce((sum, service) => sum + service.priceMinor, 0)
  const totalMin = chosen.reduce((sum, service) => sum + service.durationMin, 0)

  const href =
    selectedIds.length > 0 ? `${bookHref}?services=${selectedIds.join(',')}` : bookHref

  return (
    <div className={cn('bento flex flex-col gap-4 p-5', className)}>
      <h2 className="t-print text-slate">{t('cust.panelTitle')}</h2>

      <WaitBadge status={live} size="lg" className="w-full" />

      <div className="bg-mirror rounded-card flex flex-col gap-1.5 px-4 py-3">
        <NowServing serial={live.nowServingSerial} />
        <p className="t-meta text-slate" data-live>
          {live.queueLength > 0
            ? t('status.waiting', { n: n(live.queueLength) })
            : t('status.noneWaiting')}
        </p>
      </div>

      <hr className="border-line border-t border-dashed" />

      {chosen.length === 0 ? (
        <p className="t-meta text-slate">{t('cust.panelEmpty')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {chosen.map((service) => (
              <li key={service.id} className="flex items-baseline justify-between gap-3">
                <span className="t-body text-ink min-w-0 truncate">
                  {locale === 'bn' && service.nameBn ? service.nameBn : service.name}
                </span>
                <span className="t-num t-meta text-slate shrink-0">
                  {formatMoney(service.priceMinor, locale)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-line flex items-baseline justify-between gap-3 border-t pt-3">
            <span className="t-print text-slate">{t('book.total')}</span>
            <span className="t-serial text-ink" data-live>
              {formatMoney(totalMinor, locale)}
            </span>
          </div>

          <p className="t-meta text-slate t-num">
            {t('salon.durationMin', { n: n(totalMin) })}
          </p>
        </>
      )}

      <Link
        href={href}
        className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full')}
      >
        {chosen.length > 0 ? t('cust.panelCta') : t('home.bookNow')}
      </Link>

      <p className="t-meta text-slate">{t('book.payAtShop')}</p>
    </div>
  )
}

export default SalonBookingPanel
