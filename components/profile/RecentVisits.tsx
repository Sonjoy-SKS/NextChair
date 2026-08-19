'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Stagger, StaggerItem } from '@/components/motion'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { useLocale } from '@/lib/i18n/client'

/**
 * The serial stubs.
 *
 * A number the shop actually called out is the one souvenir this product
 * makes, so the account screen keeps the last few of them as torn-off stubs
 * rather than as another row of grey statistics. The perforated edge is the
 * same `.ticket` edge as everywhere else — the signature object, in the place
 * where somebody would look back at it.
 *
 * Every value here is a snapshot column: the serial, the salon-local date and
 * the total charged at the time. A later price edit does not rewrite these
 * (blueprint §4.2), which is exactly why they are safe to show as history.
 *
 * Renders nothing when there is no finished visit — the empty state for this
 * screen belongs to the tiles above it, and two "nothing here yet" cards in a
 * row is one too many.
 */

export type RecentVisit = {
  appointmentId: string
  /** The shop's own name. Never translated. */
  salonName: string
  /** Raw, so the numerals localise with the reader rather than on the server. */
  serial: number
  /** Salon-local day, formatted on the server, e.g. `Tue 18 Aug`. */
  date: string
  /** Already formatted from integer minor units, e.g. `৳450`. */
  total: string
}

export type RecentVisitsProps = {
  visits: RecentVisit[]
}

export function RecentVisits({ visits }: RecentVisitsProps) {
  const { t, n } = useLocale()

  if (visits.length === 0) return null

  return (
    <section className="border-line-soft mt-5 border-t pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-3">
        <div className="min-w-0">
          <h3 className="t-body text-ink font-medium">{t('profile.recent')}</h3>
          <p className="t-meta text-slate pt-0.5">{t('profile.recentLead')}</p>
        </div>
        <Link
          href="/bookings"
          className="t-meta text-enamel-ink hover:text-ink focus-visible:outline-enamel inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-field)] px-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {t('profile.recentAll')}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      <Stagger as="ul" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" step={0.05}>
        {visits.map((visit) => (
          <StaggerItem key={visit.appointmentId} as="li">
            <SerialTicket variant="stub" className="flex h-full flex-col gap-1">
              <span className="t-print text-slate">{t('profile.recentSerial')}</span>
              <span className="t-serial text-ink">{n(visit.serial)}</span>
              <span className="t-meta text-ink truncate pt-1">{visit.salonName}</span>
              <span className="t-meta text-slate truncate">
                {visit.date} · {visit.total}
              </span>
            </SerialTicket>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

export default RecentVisits
