'use client'

import type { CSSProperties } from 'react'
import { useT } from '@/lib/i18n/client'
import type { BoardAppointment } from '@/lib/owner/board'
import { formatClock } from '@/lib/utils/time'

/**
 * `WAITING (3)` and the queue under it (design-system §5.5).
 *
 * Deliberately not interactive. Every row could carry a cancel button and the
 * board would be worse for it — the two taps that matter are on the chairs, and
 * anything else lives on /dashboard/calendar. The ALL-CAPS heading is the
 * ticket's printed voice (`.t-print` uppercases in CSS), so the dictionary
 * string stays sentence case.
 *
 * A booked time is exact and shown as `4:55 PM`. A walk-in's time is an
 * estimate and always carries the tilde — never promise a time you cannot keep
 * (design-system §7.7).
 *
 * The queue is dealt one row at a time (v2 §5). Only the first `STAGGER_CAP`
 * rows travel: past about eight the last row arrives so late it reads as a bug
 * rather than as motion.
 *
 * ⚠ The entrance is the CSS `.rise` helper, not `<Stagger>`. The JS primitive
 * writes `opacity: 0` into the server HTML, and this list is server-rendered
 * with the real queue so the owner never opens the board to nothing — an
 * invisible queue waiting on a bundle to hydrate throws that away (v2 §5).
 */

const OWNER_DIGITS = 'en' as const
const STAGGER_CAP = 8
const STAGGER_STEP_MS = 60

export type WaitingListProps = {
  appointments: BoardAppointment[]
  timezone: string
}

export function WaitingList({ appointments, timezone }: WaitingListProps) {
  const t = useT()
  const heading = t('owner.waitingHead', { n: appointments.length })

  return (
    <section
      aria-label={heading}
      className="glass-dark sheen rounded-tile flex flex-col gap-1 px-4 py-3.5"
    >
      <h2 className="t-print text-enamel-lift">{heading}</h2>

      {appointments.length === 0 ? (
        <p className="t-body text-slate-soft mt-1">{t('owner.waitingEmpty')}</p>
      ) : (
        <ul className="divide-ink-raised mt-1 divide-y">
          {appointments.map((appt, index) => (
            <li
              key={appt.id}
              className="rise flex min-h-14 items-center gap-3 py-2.5"
              style={
                {
                  '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                } as CSSProperties
              }
            >
              <span className="t-num text-enamel-lift shrink-0 text-base">#{appt.serial}</span>
              <span className="t-body text-chalk min-w-0 flex-1 truncate">
                {[appt.customerName, appt.services.join(' + ')]
                  .filter((part) => part.length > 0)
                  .join(' · ')}
              </span>
              <span className="t-num text-mirror shrink-0 text-sm" data-live>
                {appt.kind === 'walkin' ? '~' : ''}
                {formatClock(new Date(appt.startsAt), timezone, OWNER_DIGITS)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default WaitingList
