'use client'

import type { CSSProperties } from 'react'
import Link from 'next/link'
import { CalendarCheck } from 'lucide-react'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { CancelBookingDialog } from '@/components/booking/CancelBookingDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { LiftCard } from '@/components/motion'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AppointmentStatus } from '@/lib/db/schema'
import type { MessageKey } from '@/lib/i18n'
import { useLocale } from '@/lib/i18n/client'
import { formatMoney } from '@/lib/utils/money'
import { formatDateTime } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * Upcoming + past (design-system §5.6 rules, §7.5 copy).
 *
 * Each row is a `SerialTicket` stub, because the serial IS the booking — the
 * customer remembers "I'm 17", not "I'm the 4:30 one". So the serial is set on
 * its own plate at the left edge, the way it is printed on the paper token.
 */

export type BookingRow = {
  id: string
  serial: number
  status: AppointmentStatus
  kind: 'booking' | 'walkin'
  startsAt: string
  totalMinor: number
  serviceNames: string[]
  salonName: string
  timezone: string
}

export type BookingListProps = {
  upcoming: BookingRow[]
  past: BookingRow[]
  /** The server's clock, so the 60-minute cancel rule is judged by one clock. */
  nowMs: number
}

const STATUS_LABEL: Partial<Record<AppointmentStatus, MessageKey>> = {
  pending: 'ticket.pending',
  in_progress: 'ticket.inProgress',
  completed: 'ticket.completed',
  cancelled_by_customer: 'ticket.cancelled',
  cancelled_by_salon: 'ticket.rejected',
  no_show: 'ticket.noShow',
}

/** A booking still holding a chair — the ones worth an enamel serial plate. */
const ACTIVE: AppointmentStatus[] = ['pending', 'confirmed', 'in_progress']

/**
 * CSS entrance, not `<Stagger>`: this list is rendered on the SERVER, and a JS
 * stagger ships `opacity: 0` in the HTML — a hydration that never lands would
 * hide the customer's own bookings (v2 §5).
 */
const STAGGER_STEP_MS = 60
const STAGGER_CAP = 8

function riseDelay(index: number): CSSProperties {
  return { '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms` } as CSSProperties
}

export function BookingList({ upcoming, past, nowMs }: BookingListProps) {
  const t = useLocale().t

  return (
    <Tabs defaultValue="upcoming">
      {/* Full-width on a phone, where two tabs share the screen; its own width
          from `lg`, where a 1400px segmented control is just a stripe. */}
      <TabsList className="w-full shadow-[var(--shadow-inset)] lg:w-fit">
        <TabsTrigger value="upcoming">{t('bookings.upcoming')}</TabsTrigger>
        <TabsTrigger value="past">{t('bookings.past')}</TabsTrigger>
      </TabsList>

      <TabsContent value="upcoming">
        {upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck className="size-5" aria-hidden />}
            title={t('bookings.empty')}
            action={
              <Button render={<Link href="/home">{t('bookings.emptyAction')} →</Link>} />
            }
          />
        ) : (
          <ul className={GRID}>
            {upcoming.map((booking, index) => (
              <li key={booking.id} className="rise h-full" style={riseDelay(index)}>
                <BookingCard booking={booking} nowMs={nowMs} cancellable />
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="past">
        {past.length === 0 ? (
          <EmptyState title={t('bookings.emptyPast')} />
        ) : (
          <ul className={GRID}>
            {past.map((booking, index) => (
              <li key={booking.id} className="rise h-full" style={riseDelay(index)}>
                <BookingCard booking={booking} nowMs={nowMs} />
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  )
}

/**
 * One column on a phone, two from `lg`, three on a wide monitor. Forty serials
 * in a single 1400px-wide column is a scroll nobody finishes; the cards are
 * self-contained, so they tile without losing anything.
 */
/**
 * `grid-cols-1` is deliberate: a bare `grid` gets one implicit `auto` column
 * sized by its min-content, and the salon name on each card is `truncate`
 * (`white-space: nowrap`), so a long name sizes the column to the whole
 * untruncated string and scrolls the page sideways at 360px. `minmax(0, 1fr)`
 * is what lets the ellipsis happen. Same fix as the wait board.
 */
const GRID = 'grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3'

function BookingCard({
  booking,
  nowMs,
  cancellable,
}: {
  booking: BookingRow
  nowMs: number
  cancellable?: boolean
}) {
  const { t, n, locale } = useLocale()
  const statusKey = STATUS_LABEL[booking.status]
  const isActive = ACTIVE.includes(booking.status)

  return (
    <LiftCard className="h-full">
      <SerialTicket variant="stub" className="flex h-full flex-col gap-3">
        <div className="flex items-start gap-3">
          {/* The serial on its own plate — it is what the customer remembers. */}
          <span
            className={cn(
              // `min-w`, not `w`: a four-digit serial has to grow the plate
              // rather than spill out of it.
              'rounded-ticket flex min-w-16 shrink-0 flex-col items-center justify-center gap-0.5 px-2.5 py-2',
              isActive ? 'text-chalk' : 'bg-mirror text-slate',
            )}
            style={isActive ? { background: 'var(--gradient-ink)' } : undefined}
          >
            <span className="t-print opacity-75">{t('ticket.serial')}</span>
            <span className="t-serial">{n(booking.serial)}</span>
          </span>

          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="t-h2 text-ink truncate">{booking.salonName}</span>
            <span className="t-meta text-slate truncate">
              {booking.serviceNames.join(' + ')}
            </span>
            <span className="t-meta text-slate t-num">
              {formatDateTime(new Date(booking.startsAt), booking.timezone, locale)}
            </span>
          </span>

          <span className="t-num t-body text-ink shrink-0">
            {formatMoney(booking.totalMinor, locale)}
          </span>
        </div>

        {statusKey ? (
          <p
            className={cn(
              't-meta rounded-card px-3 py-1.5',
              booking.status === 'in_progress'
                ? 'bg-enamel-soft text-enamel-ink'
                : 'bg-mirror text-slate',
            )}
          >
            {t(statusKey)}
          </p>
        ) : null}

        {/* `mt-auto` lines the buttons up across a row of tiled cards. */}
        <div className="border-line-soft mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
          <Button
            size="sm"
            variant="secondary"
            render={<Link href={`/serial/${booking.id}`}>{t('bookings.viewTicket')}</Link>}
          />
          {cancellable ? (
            <CancelBookingDialog
              appointmentId={booking.id}
              startsAt={booking.startsAt}
              nowMs={nowMs}
              size="sm"
            />
          ) : null}
        </div>
      </SerialTicket>
    </LiftCard>
  )
}

export default BookingList
