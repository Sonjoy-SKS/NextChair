'use client'

import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Phone, Navigation, WifiOff } from 'lucide-react'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { NowServing } from '@/components/ticket/NowServing'
import { CancelBookingDialog } from '@/components/booking/CancelBookingDialog'
import { CountUp } from '@/components/motion'
import { Button } from '@/components/ui/button'
import type { LiveStatus } from '@/lib/availability/types'
import type { AppointmentStatus } from '@/lib/db/schema'
import { useLocale } from '@/lib/i18n/client'
import { POLL_LIVE_MS } from '@/lib/constants'
import { formatMoney } from '@/lib/utils/money'
import { formatDateTime, MINUTE_MS } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * The payoff screen (design-system §5.4).
 *
 * Everything else in this app is quiet so that this one screen can be loud: a
 * number, a chair, a time — the paper token the product is made of.
 *
 * It polls `/api/me/queue` every 20 s, paused while the tab is hidden, and when
 * `nowServing === yourSerial` it does the only three things the design allows:
 * a 2px enamel border, the header changes to "Your turn — go in", and ONE
 * vibration. Never on every poll, never under prefers-reduced-motion.
 */

export type TicketItem = {
  name: string
  priceMinor: number
  durationMin: number
}

/** The polled shape. `/api/me/queue` produces exactly this. */
export type QueueEntry = {
  id: string
  serial: number
  status: AppointmentStatus
  kind: 'booking' | 'walkin'
  /** ISO instants. */
  startsAt: string
  endsAt: string
  localDate: string
  totalMinor: number
  notes: string | null
  chairName: string | null
  /** 1-based position among the salon's active chairs — "Chair 2". */
  chairIndex: number
  items: TicketItem[]
  salon: {
    id: string
    slug: string
    name: string
    phone: string | null
    timezone: string
    area: string | null
    lat: number | null
    lng: number | null
  }
  live: LiveStatus
}

export type QueueResponse = {
  entries: QueueEntry[]
  /** Server clock, so "25 min away" never depends on a wrong device clock. */
  generatedAt: string
}

const TERMINAL: AppointmentStatus[] = [
  'completed',
  'cancelled_by_customer',
  'cancelled_by_salon',
  'no_show',
]

const STATUS_NOTE: Partial<Record<AppointmentStatus, 'ticket.completed' | 'ticket.cancelled' | 'ticket.rejected' | 'ticket.noShow' | 'ticket.pending' | 'ticket.inProgress'>> = {
  completed: 'ticket.completed',
  cancelled_by_customer: 'ticket.cancelled',
  cancelled_by_salon: 'ticket.rejected',
  no_show: 'ticket.noShow',
  pending: 'ticket.pending',
  in_progress: 'ticket.inProgress',
}

async function fetchQueue(): Promise<QueueResponse> {
  const response = await fetch('/api/me/queue', { cache: 'no-store' })
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as QueueResponse
}

export type LiveTicketProps = {
  entry: QueueEntry
  generatedAt: string
}

export function LiveTicket({ entry: initialEntry, generatedAt }: LiveTicketProps) {
  const { t, n, locale } = useLocale()

  const query = useQuery({
    queryKey: ['me', 'queue'],
    queryFn: fetchQueue,
    initialData: { entries: [initialEntry], generatedAt },
    // Paused on a hidden tab: a phone in a pocket must not poll for an hour.
    refetchInterval: () =>
      typeof document !== 'undefined' && document.hidden ? false : POLL_LIVE_MS,
    refetchIntervalInBackground: false,
  })

  const entry = query.data.entries.find((row) => row.id === initialEntry.id) ?? initialEntry
  const nowMs = Date.parse(query.data.generatedAt)

  const { live, serial, salon } = entry
  const isTerminal = TERMINAL.includes(entry.status)
  const isYourTurn = !isTerminal && live.nowServingSerial === serial

  useTurnBuzz(isYourTurn, entry.id)

  const startsAt = new Date(entry.startsAt)
  const awayMin = Math.max(0, Math.round((startsAt.getTime() - nowMs) / MINUTE_MS))
  const showAway = !isTerminal && entry.status !== 'in_progress'

  const statusNote = STATUS_NOTE[entry.status]
  const directions =
    salon.lat !== null && salon.lng !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${salon.lat},${salon.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          [salon.name, salon.area].filter(Boolean).join(' '),
        )}`

  return (
    <div className="flex flex-col gap-3">
      {/* ── the event ──────────────────────────────────────────────────────
          The one moment this whole app exists for. The glow lives on the ticket
          (`.ticket-turn`), so the pulse lives here on a 8px dot — putting
          `.pulse-live` on the ticket itself would animate the same box-shadow
          property and stamp out `--shadow-glow`. */}
      {isYourTurn ? (
        <div
          role="status"
          className="rounded-tile text-chalk sheen flex items-center gap-3 px-5 py-4 shadow-[var(--shadow-md)]"
          style={{ background: 'var(--gradient-brand)' }}
        >
          <span aria-hidden className="bg-chalk pulse-live block size-2 shrink-0 rounded-pill" />
          <span className="flex min-w-0 flex-col">
            <span className="t-h2">{t('ticket.yourTurn')}</span>
            <span className="t-meta opacity-85">{t('ticket.turnBody')}</span>
          </span>
        </div>
      ) : null}

      {/* On a monitor the ticket is a centred hero (the page caps it at
          `max-w-2xl`), so it can afford more air inside. `.ticket` owns
          padding-left — the perforation gutter — so only the other three
          sides are ours to grow. */}
      <SerialTicket
        variant="full"
        isYourTurn={isYourTurn}
        className="flex flex-col gap-5 lg:gap-6 lg:py-9 lg:pr-8"
        as="article"
      >
        {/* ── the shop, sentence case: ALL CAPS stays on the printed labels ── */}
        <div className="flex flex-col gap-1">
          {/* A shop name is arbitrary text and may contain no spaces at all;
              without `break-words` one long word runs off a 360px screen. */}
          <h1 className="t-h2 text-ink break-words">{salon.name}</h1>
          {salon.area ? <p className="t-meta text-slate">{salon.area}</p> : null}
        </div>

        <hr className="border-line border-t border-dashed" />

        {/* ── the number ─────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-1">
          <p className={cn('t-print', isYourTurn ? 'text-enamel-ink' : 'text-slate')}>
            {isYourTurn ? t('ticket.yourTurn') : t('ticket.serial')}
          </p>
          {/* A headline numeral — the one kind of text `.t-gradient` is for. */}
          <p className="t-wait t-gradient" data-live>
            {n(serial)}
          </p>
        </div>

        {/* ── now serving: flips when the shop taps Done ──────────────────── */}
        {!isTerminal && live.isOpen ? (
          <div className="bg-mirror rounded-card flex flex-col gap-1.5 px-4 py-3">
            <NowServing serial={live.nowServingSerial} />
            {showAway ? (
              <p className="t-print text-slate">
                {awayMin === 0 ? (
                  t('ticket.nextUp')
                ) : (
                  <CountUp
                    value={awayMin}
                    format={(value) => t('ticket.awayMin', { n: n(value) })}
                  />
                )}
              </p>
            ) : null}
          </div>
        ) : null}

        {statusNote ? (
          <p
            className={cn(
              't-meta rounded-card px-3 py-2',
              entry.status === 'in_progress'
                ? 'bg-enamel-soft text-enamel-ink'
                : 'bg-mirror text-slate',
            )}
          >
            {t(statusNote)}
          </p>
        ) : null}

        <hr className="border-line border-t border-dashed" />

        {/* ── what it is, what it costs ───────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-1.5">
            {entry.items.map((item, index) => (
              // The name is a snapshot of whatever the shop typed, so it is the
              // half that must give: `min-w-0` lets it wrap and `shrink-0`
              // keeps the price whole. Without both, a long service name pushed
              // the price past the right edge at 360px.
              <li key={`${item.name}-${index}`} className="flex items-baseline justify-between gap-3">
                <span className="t-body text-ink min-w-0 break-words">{item.name}</span>
                <span className="t-num t-body text-ink shrink-0">
                  {formatMoney(item.priceMinor, locale)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-line flex items-baseline justify-between gap-3 border-t pt-2">
            <span className="t-print text-slate">{t('book.total')}</span>
            <span className="t-serial text-ink">{formatMoney(entry.totalMinor, locale)}</span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <p className="t-meta text-ink">
            <span className="t-num">{formatDateTime(startsAt, salon.timezone, locale)}</span>
            {' · '}
            {t('ticket.chair', { n: n(entry.chairIndex) })}
            {entry.chairName ? ` — ${entry.chairName}` : ''}
          </p>
          <p className="t-meta text-slate">{t('ticket.payAtShop')}</p>
        </div>

        {/* ── the two things a waiting customer actually needs ────────────── */}
        <div className="flex flex-wrap gap-2">
          <Button
            render={
              <a href={directions} target="_blank" rel="noreferrer noopener">
                <Navigation aria-hidden />
                {t('ticket.getDirections')}
              </a>
            }
            variant="secondary"
            className="flex-1"
          />
          {salon.phone ? (
            <Button
              render={
                <a href={`tel:${salon.phone}`}>
                  <Phone aria-hidden />
                  {t('ticket.callShop')}
                </a>
              }
              variant="secondary"
              className="flex-1"
            />
          ) : null}
        </div>

        {/* ── quiet, text-only, behind a confirm (§5.4) ───────────────────── */}
        {!isTerminal ? (
          <CancelBookingDialog
            appointmentId={entry.id}
            startsAt={entry.startsAt}
            nowMs={nowMs}
          />
        ) : null}
      </SerialTicket>

      {/* ── stale / offline: keep the last known numbers, say they are old ── */}
      {query.isError ? (
        <p role="status" className="bento t-meta text-slate flex items-center gap-2 px-4 py-3">
          <WifiOff className="size-4 shrink-0" aria-hidden />
          {t('home.offline')}
        </p>
      ) : !isTerminal ? (
        <p className="t-print text-slate flex items-center justify-center gap-2">
          <span aria-hidden className="bg-enamel block size-1.5 rounded-pill" />
          {t('ticket.liveLabel')}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The ONLY vibration in the app, and the only time the app is allowed to touch
 * the customer physically: their turn has actually come.
 *
 *  · guarded — `navigator.vibrate` does not exist on iOS Safari
 *  · once — a ref, not the poll, decides. Twenty polls must not buzz twenty times
 *  · never under prefers-reduced-motion — a haptic is motion
 */
function useTurnBuzz(isYourTurn: boolean, appointmentId: string) {
  const buzzedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!isYourTurn) return
    if (buzzedFor.current === appointmentId) return
    buzzedFor.current = appointmentId

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    navigator.vibrate?.(200)
  }, [isYourTurn, appointmentId])
}

export default LiveTicket
