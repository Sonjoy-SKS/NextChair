import { describe, expect, it } from 'vitest'
import { getLiveStatus } from '@/lib/availability/live'
import { FREE_HORIZON_MIN } from '@/lib/availability/constants'
import type {
  AppointmentInput,
  HoursInput,
  SalonInput,
  StaffInput,
} from '@/lib/availability/types'
import { instantFromLocal, timeToMinutes } from '@/lib/utils/time'

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * `queueAhead` — the number on the wait board, and the way it used to lie.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Blueprint §6.3 says `queueAhead = Σ duration of waiting walk-ins assigned to
 * this staff`, which is right for the design it was written against: walk-ins as
 * an unscheduled list of people standing about. This implementation made a
 * different (better) choice — a walk-in IS an appointment, with a real
 * `startsAt`/`endsAt`, so it holds the chair through the same exclusion
 * constraint as everything else.
 *
 * Those two decisions do not compose. Summing the durations of rows that already
 * have scheduled ranges counts the same minutes twice: a walk-in due in four
 * hours is too far out to be picked as `next` (so `busyUntil` is already `now`),
 * yet its duration was still added on top — producing `freeChairs: 0` and a
 * fabricated wait on a chair that was standing empty.
 *
 * The queue is chained over the schedule now, stopping at the first real gap.
 */

const TZ = 'Asia/Dhaka'
const DATE = '2026-08-17'
const MIN = 60_000

const SALON: SalonInput = {
  id: 'salon-1',
  timezone: TZ,
  isOpenNow: true,
  slotStepMin: 15,
  bufferMin: 0,
  minLeadMin: 30,
}

const ALL_WEEK: HoursInput[] = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  opensAt: '09:00',
  closesAt: '23:00',
  isClosed: false,
}))

function at(hhmm: string, localDate = DATE): Date {
  return instantFromLocal(localDate, timeToMinutes(hhmm), TZ)
}

const NOW = at('12:00')

function shift(minutes: number, from: Date = NOW): Date {
  return new Date(from.getTime() + minutes * MIN)
}

const CHAIR: StaffInput = { id: 'chair-a', name: 'Rakib', isActive: true }

let serial = 0
function appointment(over: {
  staffId?: string
  kind?: 'booking' | 'walkin'
  status?: string
  startsAt: Date
  durationMin?: number
  startedAt?: Date | null
}): AppointmentInput {
  serial += 1
  const durationMin = over.durationMin ?? 30
  return {
    id: `appt-${serial}`,
    staffId: over.staffId ?? CHAIR.id,
    status: over.status ?? 'confirmed',
    kind: over.kind ?? 'walkin',
    serial,
    startsAt: over.startsAt,
    endsAt: new Date(over.startsAt.getTime() + durationMin * MIN),
    startedAt: over.startedAt ?? null,
    completedAt: null,
    expectedMin: durationMin,
  }
}

function run(appointments: AppointmentInput[], staff: StaffInput[] = [CHAIR]) {
  return getLiveStatus({
    salon: SALON,
    staff,
    salonHours: ALL_WEEK,
    appointments,
    lastActivityAt: shift(-5),
    now: NOW,
  })
}

describe('getLiveStatus — a distant walk-in does not fake a wait', () => {
  it('leaves the chair FREE when the only walk-in is hours away', () => {
    /*
     * THE BUG. The walk-in starts in four hours, so it is not `next` and
     * `busyUntil` is `now` — but its 45 minutes were summed into `queueAhead`
     * anyway, giving readyAt = now + 45. The board told a customer standing in
     * front of an empty chair to wait three quarters of an hour.
     */
    const live = run([appointment({ startsAt: shift(240), durationMin: 45 })])

    expect(live.freeChairs, 'the chair is empty for the next four hours').toBe(1)
    expect(live.waitMin, 'a free chair means no wait').toBe(0)
  })

  it('still counts a walk-in queued right behind the person in the chair', () => {
    // The behaviour that was CORRECT before, and has to survive the fix: a cut
    // with 20 minutes left plus a 25-minute walk-in booked to follow it.
    const live = run([
      appointment({
        kind: 'booking',
        status: 'in_progress',
        startsAt: shift(-10),
        startedAt: shift(-10),
        durationMin: 30,
      }),
      appointment({ startsAt: shift(20), durationMin: 25 }),
    ])

    expect(live.freeChairs).toBe(0)
    expect(live.waitMin).toBe(45)
  })

  it('chains a whole queue of walk-ins booked back to back', () => {
    const live = run([
      appointment({
        kind: 'booking',
        status: 'in_progress',
        startsAt: shift(-10),
        startedAt: shift(-10),
        durationMin: 30,
      }),
      appointment({ startsAt: shift(20), durationMin: 25 }),
      appointment({ startsAt: shift(45), durationMin: 20 }),
    ])

    expect(live.waitMin, '20 left + 25 + 20').toBe(65)
  })

  it('stops chaining at a real gap in the book', () => {
    // 20 minutes of cutting left, then nothing until 15:00. The chair is free at
    // 12:20, not at 15:30 — the afternoon appointment is a booking, not a queue.
    const live = run([
      appointment({
        kind: 'booking',
        status: 'in_progress',
        startsAt: shift(-10),
        startedAt: shift(-10),
        durationMin: 30,
      }),
      appointment({ startsAt: at('15:00'), durationMin: 30 }),
    ])

    expect(live.waitMin).toBe(20)
  })

  it('uses the same FREE_HORIZON grace at both ends of the calculation', () => {
    // A walk-in starting exactly FREE_HORIZON_MIN after the chair would be free
    // is still "the queue"; one minute later is a gap. Whatever the constant is
    // set to, the two ends must agree, or a chair can be both free and busy.
    const justInside = run([
      appointment({
        kind: 'booking',
        status: 'in_progress',
        startsAt: shift(-10),
        startedAt: shift(-10),
        durationMin: 30,
      }),
      appointment({ startsAt: shift(20 + FREE_HORIZON_MIN), durationMin: 30 }),
    ])
    expect(justInside.waitMin).toBe(20 + FREE_HORIZON_MIN + 30)

    const justOutside = run([
      appointment({
        kind: 'booking',
        status: 'in_progress',
        startsAt: shift(-10),
        startedAt: shift(-10),
        durationMin: 30,
      }),
      appointment({ startsAt: shift(21 + FREE_HORIZON_MIN), durationMin: 30 }),
    ])
    expect(justOutside.waitMin).toBe(20)
  })

  it('does not double-count the row that is already holding the chair', () => {
    // An imminent walk-in is picked as `next` AND is a waiting walk-in. Counting
    // it in both places is the other half of the same double-count.
    const live = run([appointment({ startsAt: shift(10), durationMin: 30 })])

    expect(live.freeChairs).toBe(0)
    expect(live.waitMin, '10 min until it starts + its 30 min, counted once').toBe(40)
  })

  it('keeps a genuinely empty chair free while another chair is deep in a queue', () => {
    const busy: StaffInput = { id: 'chair-b', name: 'Sohel', isActive: true }
    const live = run(
      [
        appointment({
          staffId: busy.id,
          kind: 'booking',
          status: 'in_progress',
          startsAt: shift(-10),
          startedAt: shift(-10),
          durationMin: 60,
        }),
        appointment({ staffId: busy.id, startsAt: shift(50), durationMin: 30 }),
        // chair-a has one walk-in, but not until this evening.
        appointment({ staffId: CHAIR.id, startsAt: at('19:00'), durationMin: 30 }),
      ],
      [CHAIR, busy],
    )

    expect(live.freeChairs).toBe(1)
    expect(live.waitMin).toBe(0)
    // The evening row is still a waiting walk-in as far as the queue count goes;
    // being scheduled later does not make it disappear from the day. The
    // in-progress cut is not waiting for anything, so it is not in the queue.
    expect(live.queueLength).toBe(2)
  })
})
