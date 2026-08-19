/**
 * Live status — blueprint §6.3. This produces the one big number on the wait
 * board, so it is the most load-bearing function in the product.
 *
 * ⚠ THE RULE: no `new Date()` in this file either. `now` is an argument.
 */

import {
  localDateFor,
  MINUTE_MS,
  minutesSinceLocalMidnight,
  timeToMinutes,
  weekdayFor,
} from '@/lib/utils/time'
import {
  FREE_HORIZON_MIN,
  QUEUE_HORIZON_MIN,
  STALE_ACTIVITY_MIN,
} from './constants'
import { isOccupying } from './slots'
import type { AppointmentInput, HoursInput, LiveStatus, SalonInput, StaffInput } from './types'

export type GetLiveStatusInput = {
  salon: SalonInput
  staff: StaffInput[]
  salonHours: HoursInput[]
  appointments: AppointmentInput[]
  /** The owner's most recent Start/Done tap. null = they have never acted. */
  lastActivityAt: Date | null
  now: Date
}

/**
 * Is `now` inside the salon's hours?
 *
 * Two windows are checked, not one: a shop open 18:00–01:00 is still open at
 * 00:30, but at 00:30 the local calendar date has already rolled over, so the
 * relevant row is YESTERDAY's weekday with its window extended past midnight.
 */
function isWithinHours(salonHours: HoursInput[], now: Date, timezone: string): boolean {
  const localDate = localDateFor(now, timezone)
  const weekday = weekdayFor(now, timezone)
  const nowMin = minutesSinceLocalMidnight(now, localDate, timezone)

  const check = (hours: HoursInput | undefined, minutes: number): boolean => {
    if (!hours || hours.isClosed) return false
    const start = timeToMinutes(hours.opensAt)
    let end = timeToMinutes(hours.closesAt)
    if (end <= start) end += 1440
    return minutes >= start && minutes < end
  }

  const today = salonHours.find((h) => h.weekday === weekday)
  if (check(today, nowMin)) return true

  // Yesterday's window, seen from today's midnight: 01:00 today is minute 1500
  // of yesterday's grid.
  const yesterday = salonHours.find((h) => h.weekday === (weekday + 6) % 7)
  return check(yesterday, nowMin + 1440)
}

/** A row that is queued but has not been started yet. */
function isWaiting(appt: AppointmentInput, nowMs: number): boolean {
  return (
    (appt.status === 'pending' || appt.status === 'confirmed') &&
    appt.startedAt === null &&
    appt.endsAt.getTime() > nowMs
  )
}

export function getLiveStatus(input: GetLiveStatusInput): LiveStatus {
  const { salon, staff, salonHours, appointments, lastActivityAt, now } = input
  const nowMs = now.getTime()
  const activeStaff = staff.filter((s) => s.isActive)
  const totalChairs = activeStaff.length
  const occupying = appointments.filter((a) => isOccupying(a.status))

  /**
   * `confidence` is a FEATURE, not a hedge. If the owner last tapped a button
   * 90+ minutes ago the board says "last seen 2h ago" instead of a confident
   * fake number — lying about a wait time once loses the customer forever.
   *
   * But absence of activity is not the same as stale data. A shop that opened
   * ten minutes ago and has had no customers has nothing to be stale ABOUT:
   * there is no in-flight appointment whose progress we could be wrong about.
   * So: live when the owner acted recently, OR when there is nothing occupying
   * a chair at all. Stale only when rows are in flight and nobody is touching
   * them.
   */
  const recentlyActive =
    lastActivityAt !== null && nowMs - lastActivityAt.getTime() < STALE_ACTIVITY_MIN * MINUTE_MS
  const confidence: LiveStatus['confidence'] =
    recentlyActive || occupying.length === 0 ? 'live' : 'stale'

  const closed: LiveStatus = {
    isOpen: false,
    totalChairs,
    freeChairs: 0,
    waitMin: 0,
    nowServingSerial: null,
    queueLength: 0,
    confidence,
    lastActivityAt: lastActivityAt ? lastActivityAt.toISOString() : null,
  }

  // The owner's master switch beats the schedule, in both directions of
  // surprise: hours say open, switch says closed → closed.
  if (!salon.isOpenNow) return closed
  if (!isWithinHours(salonHours, now, salon.timezone)) return closed

  const freeHorizonMs = FREE_HORIZON_MIN * MINUTE_MS
  const readyAts: number[] = []

  for (const chair of activeStaff) {
    const mine = occupying.filter((a) => a.staffId === chair.id)

    // The chair's current occupant, if any: the most recently started one.
    const inProgress = mine
      .filter((a) => a.status === 'in_progress')
      .sort((a, b) => startedMs(b) - startedMs(a))[0]

    let busyUntil: number
    let holdingId: string | null = null

    if (inProgress) {
      // NEVER in the past: a 30-minute cut that started 40 minutes ago is
      // finishing now, not ten minutes ago.
      busyUntil = Math.max(nowMs, startedMs(inProgress) + inProgress.expectedMin * MINUTE_MS)
      holdingId = inProgress.id
    } else {
      const next = mine
        .filter(
          (a) =>
            a.status === 'confirmed' &&
            a.endsAt.getTime() > nowMs &&
            a.startsAt.getTime() <= nowMs + freeHorizonMs,
        )
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0]

      if (next) {
        busyUntil = Math.max(nowMs, next.endsAt.getTime())
        holdingId = next.id
      } else {
        busyUntil = nowMs // free
      }
    }

    /*
     * ⚠ §6.3's `queueAhead = Σ duration of waiting walk-ins` assumed walk-ins
     * were UNSCHEDULED — a bare list of people standing about. This
     * implementation gives every walk-in a real `startsAt`/`endsAt` so it can
     * hold the chair through the exclusion constraint, which makes the blueprint
     * formula double-count: a walk-in due in four hours is not selected as
     * `next` (so `busyUntil` is already `now`), yet summing its duration on top
     * produced `freeChairs: 0` and a fabricated wait on a genuinely empty chair.
     *
     * So the queue is CHAINED over the schedule instead of summed: walk forward
     * from `busyUntil` through the rows waiting on this chair, and stop at the
     * first real gap — a row starting more than FREE_HORIZON_MIN after the chair
     * would otherwise be free is a future appointment, not a queue, and the
     * chair is honestly free before it. That is the same horizon the `next`
     * lookup above uses, so both ends of the calculation agree about what
     * "imminent" means.
     *
     * Bookings are chained as well as walk-ins: here they hold the chair through
     * exactly the same constraint, so a booking landing right after the current
     * cut delays the next person just as much as a walk-in does.
     */
    let readyAt = busyUntil
    const queued = mine
      .filter((a) => a.id !== holdingId && isWaiting(a, nowMs))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())

    for (const appt of queued) {
      if (appt.startsAt.getTime() > readyAt + freeHorizonMs) break
      readyAt = Math.max(readyAt, appt.endsAt.getTime())
    }

    readyAts.push(readyAt)
  }

  const freeChairs = readyAts.filter((ready) => ready <= nowMs).length
  // Zero chairs → no Math.min over an empty array, no Infinity, no NaN.
  const waitMin =
    freeChairs > 0 || readyAts.length === 0
      ? 0
      : Math.max(0, Math.round((Math.min(...readyAts) - nowMs) / MINUTE_MS))

  const serving = occupying
    .filter((a) => a.status === 'in_progress')
    .sort((a, b) => startedMs(b) - startedMs(a))[0]

  const queueHorizonMs = QUEUE_HORIZON_MIN * MINUTE_MS
  const queueLength = occupying.filter((a) => {
    if (!isWaiting(a, nowMs)) return false
    // Every waiting walk-in counts; bookings only once they are imminent.
    if (a.kind === 'walkin') return true
    return a.status === 'confirmed' && a.startsAt.getTime() <= nowMs + queueHorizonMs
  }).length

  return {
    isOpen: true,
    totalChairs,
    freeChairs,
    waitMin,
    nowServingSerial: serving ? serving.serial : null,
    queueLength,
    confidence,
    lastActivityAt: lastActivityAt ? lastActivityAt.toISOString() : null,
  }
}

/** `startedAt` is the truth; `startsAt` is the plan we fall back to. */
function startedMs(appt: AppointmentInput): number {
  return (appt.startedAt ?? appt.startsAt).getTime()
}
