'use client'

import type { CSSProperties } from 'react'
import { BOARD_SECONDARY } from '@/components/owner/OwnerScreenHeader'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'
import type { BoardAppointment } from '@/lib/owner/board'
import { cn } from '@/lib/utils'
import { formatClock } from '@/lib/utils/time'

/**
 * Bookings waiting for the owner to say yes — only ever visible when
 * `autoConfirm` is off, because with it on this block is always empty.
 *
 * A `pending` row holds the chair in the exclusion constraint, so leaving one
 * unanswered blocks the slot for everyone. The lazy housekeeper expires them
 * once their start time passes; until then this block is how the owner clears
 * them in one tap.
 *
 * ⚠ The entrance is the CSS `.rise` helper, not `<Stagger>`. The JS primitive
 * writes `opacity: 0` into the server HTML — an invisible list of bookings the
 * owner has to answer, waiting on a bundle to hydrate, is the one thing on this
 * screen that must not be motion-gated (v2 §5).
 */

const OWNER_DIGITS = 'en' as const
const STAGGER_CAP = 8
const STAGGER_STEP_MS = 60

export type PendingRequestsProps = {
  appointments: BoardAppointment[]
  timezone: string
  /** Ids with an action in flight. */
  busyIds: ReadonlySet<string>
  onAccept: (appointment: BoardAppointment) => void
  onReject: (appointment: BoardAppointment) => void
}

export function PendingRequests({
  appointments,
  timezone,
  busyIds,
  onAccept,
  onReject,
}: PendingRequestsProps) {
  const t = useT()
  if (appointments.length === 0) return null

  const heading = t('owner.pendingHead', { n: appointments.length })

  return (
    <section aria-label={heading} className="flex flex-col gap-2">
      <h2 className="t-print text-amber flex items-center gap-1.5">
        <span aria-hidden="true" className="bg-amber size-2 rounded-pill" />
        {heading}
      </h2>

      <ul className="flex flex-col gap-3">
        {appointments.map((appt, index) => {
          const busy = busyIds.has(appt.id)
          return (
            <li
              key={appt.id}
              className="rise"
              style={
                {
                  '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                } as CSSProperties
              }
            >
              <SerialTicket variant="board" className="sheen flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <p className="t-body text-chalk">
                    <span className="t-num text-base">#{appt.serial}</span>{' '}
                    {[appt.customerName, appt.services.join(' + ')]
                      .filter((part) => part.length > 0)
                      .join(' · ')}
                  </p>
                  <p className="t-meta text-slate-soft tabular">
                    {formatClock(new Date(appt.startsAt), timezone, OWNER_DIGITS)}
                  </p>
                </div>

                <div className="flex gap-3">
                  <Button
                    size="xl"
                    variant="primary"
                    disabled={busy}
                    onClick={() => onAccept(appt)}
                    aria-label={`${t('owner.accept')} #${appt.serial}`}
                    className="flex-[3] px-4"
                  >
                    {t('owner.accept')}
                  </Button>
                  <Button
                    size="xl"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => onReject(appt)}
                    aria-label={`${t('owner.reject')} #${appt.serial}`}
                    className={cn(BOARD_SECONDARY, 'flex-[2] px-3 text-base!')}
                  >
                    {t('owner.reject')}
                  </Button>
                </div>
              </SerialTicket>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default PendingRequests
