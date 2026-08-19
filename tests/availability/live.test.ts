import { describe, expect, it } from 'vitest'
import { getLiveStatus } from '@/lib/availability/live'
import { STALE_ACTIVITY_MIN } from '@/lib/availability/constants'
import type {
  AppointmentInput,
  HoursInput,
  SalonInput,
  StaffInput,
} from '@/lib/availability/types'
import { instantFromLocal, timeToMinutes, weekdayOfLocalDate } from '@/lib/utils/time'

/*
 * Blueprint §7's live list, plus the cases that would produce a NaN or a
 * negative wait on a real phone. The number this function returns is the whole
 * product, so "roughly right" is not good enough.
 */

const TZ = 'Asia/Dhaka'
const DATE = '2026-08-17'
const WEEKDAY = weekdayOfLocalDate(DATE)
const MIN = 60_000

const SALON: SalonInput = {
  id: 'salon-1',
  timezone: TZ,
  isOpenNow: true,
  slotStepMin: 15,
  bufferMin: 0,
  minLeadMin: 30,
}

/** Open 09:00–21:00 every day of the week. */
const ALL_WEEK: HoursInput[] = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  opensAt: '09:00',
  closesAt: '21:00',
  isClosed: false,
}))

function at(hhmm: string, localDate = DATE): Date {
  return instantFromLocal(localDate, timeToMinutes(hhmm), TZ)
}

const NOW = at('12:00')

function shift(minutes: number, from: Date = NOW): Date {
  return new Date(from.getTime() + minutes * MIN)
}

function chair(id: string, isActive = true): StaffInput {
  return { id, name: id, isActive }
}

let serialCounter = 0
function appointment(over: Partial<AppointmentInput> & Pick<AppointmentInput, 'staffId'>) {
  serialCounter += 1
  const startsAt = over.startsAt ?? NOW
  const expectedMin = over.expectedMin ?? 30
  const appt: AppointmentInput = {
    id: over.id ?? `appt-${serialCounter}`,
    staffId: over.staffId,
    status: over.status ?? 'confirmed',
    kind: over.kind ?? 'booking',
    serial: over.serial ?? serialCounter,
    startsAt,
    endsAt: over.endsAt ?? new Date(startsAt.getTime() + expectedMin * MIN),
    startedAt: over.startedAt ?? null,
    completedAt: over.completedAt ?? null,
    expectedMin,
  }
  return appt
}

function run(
  over: {
    salon?: Partial<SalonInput>
    staff?: StaffInput[]
    salonHours?: HoursInput[]
    appointments?: AppointmentInput[]
    lastActivityAt?: Date | null
    now?: Date
  } = {},
) {
  return getLiveStatus({
    salon: { ...SALON, ...over.salon },
    staff: over.staff ?? [chair('chair-a')],
    salonHours: over.salonHours ?? ALL_WEEK,
    appointments: over.appointments ?? [],
    lastActivityAt: over.lastActivityAt === undefined ? shift(-5) : over.lastActivityAt,
    now: over.now ?? NOW,
  })
}

describe('getLiveStatus — open / closed', () => {
  it('is closed when the owner switch is off, whatever the hours say', () => {
    const live = run({ salon: { isOpenNow: false } })
    expect(live.isOpen).toBe(false)
    expect(live.freeChairs).toBe(0)
    expect(live.waitMin).toBe(0)
    expect(live.queueLength).toBe(0)
    expect(live.nowServingSerial).toBeNull()
    // totalChairs is a property of the salon, not of its liveness, so it stays.
    expect(live.totalChairs).toBe(1)
  })

  it('is closed outside the day’s hours even with the switch on', () => {
    expect(run({ now: at('08:00') }).isOpen).toBe(false)
    expect(run({ now: at('21:30') }).isOpen).toBe(false)
    expect(run({ now: at('09:00') }).isOpen).toBe(true)
  })

  it('is closed when the weekday row says closed', () => {
    const closedToday = ALL_WEEK.map((h) =>
      h.weekday === WEEKDAY ? { ...h, isClosed: true } : h,
    )
    expect(run({ salonHours: closedToday }).isOpen).toBe(false)
  })

  it('stays open after midnight for a shop that closes at 01:00', () => {
    const lateNight: HoursInput[] = Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      opensAt: '18:00',
      closesAt: '01:00',
      isClosed: false,
    }))
    // 00:30 on the 18th: the local date has rolled over, but yesterday's
    // window still covers it.
    expect(run({ salonHours: lateNight, now: at('00:30', '2026-08-18') }).isOpen).toBe(true)
    expect(run({ salonHours: lateNight, now: at('02:00', '2026-08-18') }).isOpen).toBe(false)
  })
})

describe('getLiveStatus — chairs and wait', () => {
  it('no in_progress, next appointment in 45 min → 1 free chair, 0 wait', () => {
    const live = run({
      appointments: [appointment({ staffId: 'chair-a', startsAt: shift(45) })],
    })
    expect(live.isOpen).toBe(true)
    expect(live.totalChairs).toBe(1)
    expect(live.freeChairs).toBe(1)
    expect(live.waitMin).toBe(0)
  })

  it('no in_progress, next appointment in 10 min → 0 free chairs', () => {
    const live = run({
      appointments: [
        appointment({ staffId: 'chair-a', startsAt: shift(10), expectedMin: 30 }),
      ],
    })
    expect(live.freeChairs).toBe(0)
    // Busy until that appointment ends: 10 min from now + its 30 min.
    expect(live.waitMin).toBe(40)
  })

  it('in_progress started 40 min ago with a 30 min service → busyUntil is now, never the past', () => {
    const live = run({
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          startsAt: shift(-40),
          startedAt: shift(-40),
          expectedMin: 30,
        }),
      ],
    })
    expect(live.waitMin).toBe(0)
    expect(live.waitMin).toBeGreaterThanOrEqual(0)
    expect(live.freeChairs).toBe(1)
  })

  it('in_progress with time left keeps the chair busy for exactly that long', () => {
    const live = run({
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          startsAt: shift(-10),
          startedAt: shift(-10),
          expectedMin: 30,
        }),
      ],
    })
    expect(live.freeChairs).toBe(0)
    expect(live.waitMin).toBe(20)
  })

  it('takes the shortest wait across chairs, and frees only the chairs that are free', () => {
    const live = run({
      staff: [chair('chair-a'), chair('chair-b')],
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          startedAt: shift(-10),
          startsAt: shift(-10),
          expectedMin: 60,
        }),
        appointment({
          staffId: 'chair-b',
          status: 'in_progress',
          startedAt: shift(-10),
          startsAt: shift(-10),
          expectedMin: 25,
        }),
      ],
    })
    expect(live.totalChairs).toBe(2)
    expect(live.freeChairs).toBe(0)
    expect(live.waitMin).toBe(15) // chair-b, not chair-a
  })

  it('adds waiting walk-ins on the chair to its ready time', () => {
    const live = run({
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          startedAt: shift(-10),
          startsAt: shift(-10),
          expectedMin: 30,
        }),
        appointment({
          staffId: 'chair-a',
          kind: 'walkin',
          status: 'confirmed',
          startsAt: shift(20),
          expectedMin: 25,
        }),
      ],
    })
    // 20 min left on the cut + a 25 min walk-in already queued behind it.
    expect(live.waitMin).toBe(45)
    expect(live.queueLength).toBe(1)
  })

  it('never divides by zero when the salon has no chairs', () => {
    const live = run({ staff: [] })
    expect(live.totalChairs).toBe(0)
    expect(live.freeChairs).toBe(0)
    expect(live.waitMin).toBe(0)
    expect(Number.isFinite(live.waitMin)).toBe(true)
  })

  it('ignores inactive chairs', () => {
    const live = run({ staff: [chair('chair-a'), chair('chair-b', false)] })
    expect(live.totalChairs).toBe(1)
    expect(live.freeChairs).toBe(1)
  })
})

describe('getLiveStatus — serial and queue', () => {
  it('reports the most recently started in_progress serial as now serving', () => {
    const live = run({
      staff: [chair('chair-a'), chair('chair-b')],
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          serial: 7,
          startedAt: shift(-30),
          startsAt: shift(-30),
        }),
        appointment({
          staffId: 'chair-b',
          status: 'in_progress',
          serial: 9,
          startedAt: shift(-5),
          startsAt: shift(-5),
        }),
      ],
    })
    expect(live.nowServingSerial).toBe(9)
  })

  it('has no serial to show when nobody is in the chair', () => {
    expect(run().nowServingSerial).toBeNull()
  })

  it('counts waiting walk-ins plus imminent bookings in queueLength', () => {
    const live = run({
      staff: [chair('chair-a')],
      appointments: [
        appointment({ staffId: 'chair-a', kind: 'walkin', startsAt: shift(5) }),
        appointment({ staffId: 'chair-a', kind: 'booking', startsAt: shift(30) }),
        // Beyond QUEUE_HORIZON_MIN — a booking three hours out is not "a queue".
        appointment({ staffId: 'chair-a', kind: 'booking', startsAt: shift(180) }),
      ],
    })
    expect(live.queueLength).toBe(2)
  })
})

describe('getLiveStatus — confidence', () => {
  it("says 'stale' when the owner last acted 3 hours ago and work is in flight", () => {
    const live = run({
      lastActivityAt: shift(-180),
      appointments: [
        appointment({
          staffId: 'chair-a',
          status: 'in_progress',
          startedAt: shift(-180),
          startsAt: shift(-180),
        }),
      ],
    })
    expect(live.confidence).toBe('stale')
    expect(live.lastActivityAt).toBe(shift(-180).toISOString())
  })

  it("says 'live' when the owner tapped a button inside the window", () => {
    const live = run({
      lastActivityAt: shift(-(STALE_ACTIVITY_MIN - 1)),
      appointments: [appointment({ staffId: 'chair-a', status: 'in_progress' })],
    })
    expect(live.confidence).toBe('live')
  })

  it("says 'live' for an open shop with nothing to be stale about", () => {
    // A shop that opened ten minutes ago and has had no customers has no
    // in-flight row whose progress we could be wrong about. Absence of
    // activity is not the same as out-of-date activity.
    const live = run({ lastActivityAt: null, appointments: [] })
    expect(live.confidence).toBe('live')
    expect(live.lastActivityAt).toBeNull()
    expect(live.freeChairs).toBe(1)
  })

  it("says 'stale' when rows are in flight and the owner has never acted at all", () => {
    const live = run({
      lastActivityAt: null,
      appointments: [appointment({ staffId: 'chair-a', status: 'confirmed' })],
    })
    expect(live.confidence).toBe('stale')
  })
})
