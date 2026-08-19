'use client'

import { NowServing } from '@/components/ticket/NowServing'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { BOARD_SECONDARY } from '@/components/owner/OwnerScreenHeader'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'
import type { BoardAppointment, BoardChair } from '@/lib/owner/board'
import { cn } from '@/lib/utils'
import { formatClock, MINUTE_MS } from '@/lib/utils/time'

/**
 * One chair on the owner's board (design-system §5.5).
 *
 * ⚠ TWO ACTIONS. NEVER THREE. This card is glanced at from three metres away,
 * between customers, by someone holding scissors. Every tap it demands that is
 * not Start or Done is a tap that will not happen — and if those taps do not
 * happen the customer-facing wait numbers are fiction. Anything else an owner
 * might want to do with an appointment belongs on /dashboard/calendar.
 *
 * ⚠ 64px, from `size="xl"` (h-16). This is the one screen where the tap-target
 * floor is 64 and not 56, and it is the reason both buttons are readable with a
 * comb in the other hand.
 *
 * The v2 treatment adds exactly two things and no more: `.pulse-live` on the
 * chair that currently has someone in it — the only card on the screen allowed
 * to move — and the `.sheen` hairline so the dark ticket reads as lit from
 * above. The numeral flip inside `NowServing` stays the loudest motion in the
 * app (v2 §5).
 *
 * Digits stay Latin here even when the reader's locale is Bangla: the owner is
 * scanning this while working, and Latin numerals are faster to scan
 * (design-system §3). Bangla numerals are for the customer's ticket.
 */

const OWNER_DIGITS = 'en' as const

export type ChairCardProps = {
  chair: BoardChair
  timezone: string
  /** The SERVER's clock at the last poll. Never the device's. */
  nowMs: number
  /** An action on this chair is in flight — the buttons lock until it lands. */
  busy?: boolean
  onStart: (appointment: BoardAppointment) => void
  onDone: (appointment: BoardAppointment) => void
  onNoShow: (appointment: BoardAppointment) => void
}

function serialLabel(serial: number): string {
  return `#${serial}`
}

export function ChairCard({
  chair,
  timezone,
  nowMs,
  busy = false,
  onStart,
  onDone,
  onNoShow,
}: ChairCardProps) {
  const t = useT()
  const { current, next } = chair

  const heading = t('owner.chairLabel', { n: chair.position, name: chair.name })

  return (
    <section aria-label={heading} className="flex flex-col gap-2">
      <header className="flex items-center justify-between gap-3">
        {/* The number and the name are split for scanning; the heading still
            announces itself as "Chair 2 — Rakib" rather than "2 Rakib". */}
        <h2 aria-label={heading} className="flex min-w-0 items-center gap-2">
          <span className="t-num text-ink bg-enamel-lift rounded-pill shrink-0 px-2.5 py-0.5 text-sm">
            {chair.position}
          </span>
          <span className="t-h2 text-chalk min-w-0 truncate">{chair.name}</span>
        </h2>

        {current ? (
          // The dot is a static shape cue, not a second animation: the card
          // below it already carries `.pulse-live`, and two loops on one card
          // is exactly the "everything moves, so nothing means anything" the
          // motion rules exist to prevent.
          <span className="t-print text-enamel-lift flex shrink-0 items-center gap-1.5">
            <span aria-hidden="true" className="bg-enamel-lift size-2 rounded-pill" />
            {t('owner.boardServing')}
          </span>
        ) : chair.idleMin !== null ? (
          <span className="t-print text-slate-soft tabular shrink-0">
            {t('owner.chairIdle', { n: chair.idleMin })}
          </span>
        ) : null}
      </header>

      {/*
        ⚠ `min-h` and `justify-between` are what stop the board jumping every
        ten seconds. A busy chair is a numeral, two lines and two 64px buttons;
        a free one is a single sentence. In a grid every card in a row is as
        tall as the tallest, so one Done tap used to resize a whole row of
        chairs while somebody three metres away was reading it. Fixed floor,
        buttons pinned to the bottom edge — the row never moves.
      */}
      <SerialTicket
        variant="board"
        className={cn(
          'sheen flex min-h-[12rem] flex-col justify-between gap-3',
          current && 'pulse-live',
        )}
      >
        {current ? (
          <BusyChair appointment={current} timezone={timezone} nowMs={nowMs} />
        ) : next ? (
          <p className="t-body text-chalk">
            {t('owner.chairNext', {
              serial: serialLabel(next.serial),
              name: next.customerName,
              time: formatClock(new Date(next.startsAt), timezone, OWNER_DIGITS),
            })}
          </p>
        ) : (
          <p className="t-body text-mirror">{t('owner.chairFree')}</p>
        )}

        {current ? (
          // 64px, and only ever these two. DONE carries more width than
          // No-show so a hurried thumb lands on the common one.
          <div className="flex gap-3">
            <Button
              size="xl"
              variant="primary"
              disabled={busy}
              onClick={() => onDone(current)}
              aria-label={`${t('owner.done')} ${serialLabel(current.serial)}`}
              className="flex-[3] px-4 uppercase tracking-[0.08em]"
            >
              {t('owner.done')}
            </Button>
            <Button
              size="xl"
              variant="secondary"
              disabled={busy}
              onClick={() => onNoShow(current)}
              aria-label={`${t('owner.noShow')} ${serialLabel(current.serial)}`}
              className={cn(BOARD_SECONDARY, 'flex-[2] px-3 text-base!')}
            >
              {t('owner.noShow')}
            </Button>
          </div>
        ) : next ? (
          <Button
            size="xl"
            variant="primary"
            disabled={busy}
            onClick={() => onStart(next)}
            aria-label={`${t('owner.start')} ${serialLabel(next.serial)}`}
            className="w-full uppercase tracking-[0.08em]"
          >
            {t('owner.start')}
          </Button>
        ) : null}
      </SerialTicket>
    </section>
  )
}

/**
 * The person in the chair. `NowServing` owns the numeral: it flips like a
 * mechanical counter when the occupant changes and announces itself once
 * through a polite live region (design-system §4, §8).
 */
function BusyChair({
  appointment,
  timezone,
  nowMs,
}: {
  appointment: BoardAppointment
  timezone: string
  nowMs: number
}) {
  const t = useT()
  const started = appointment.startedAt ? new Date(appointment.startedAt) : null
  const minutesIn = started
    ? Math.max(0, Math.round((nowMs - started.getTime()) / MINUTE_MS))
    : null

  const detail = [
    appointment.customerName,
    appointment.services.join(' + '),
    t('salon.durationMin', { n: appointment.expectedMin }),
  ]
    .filter((part) => part.length > 0)
    .join(' · ')

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <NowServing serial={appointment.serial} tone="dark" />
      </div>

      <p className="t-body text-chalk">{detail}</p>

      {started && minutesIn !== null ? (
        <p className="t-meta text-slate-soft tabular" data-live>
          {t('owner.startedAgo', {
            time: formatClock(started, timezone, OWNER_DIGITS),
            n: minutesIn,
          })}
        </p>
      ) : (
        <p className="t-meta text-slate-soft">{t('ticket.notStarted')}</p>
      )}
    </div>
  )
}

export default ChairCard
