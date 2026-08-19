import { describe, expect, it } from 'vitest'
import {
  blockedIntervalsFor,
  chairWindow,
  firstFreeStart,
  isChairFreeFor,
  planWalkIn,
  resolveOpenWindow,
  type OpenWindow,
  type PlacementAppointment,
} from '@/lib/availability/placement'
import type { BlockInput, HoursInput, StaffHoursInput } from '@/lib/availability/types'
import { instantFromLocal, timeToMinutes, weekdayOfLocalDate } from '@/lib/utils/time'

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * Placement — the rules the DATABASE cannot enforce.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `appointments_no_overlap` stops two people being put in one chair, and it is
 * the only thing that can. It knows nothing about `blocks` (which are not
 * appointments) or `staff_hours` (which are salon-local wall clock), so if the
 * write paths get those wrong nothing downstream will catch it: a customer is
 * simply placed inside the owner's lunch break, or handed to a barber who went
 * home at two.
 *
 * `getSlots` has always honoured both. The write paths did not. These are the
 * cases that difference produced.
 */

const TZ = 'Asia/Dhaka'
const DATE = '2026-08-17'
const WEEKDAY = weekdayOfLocalDate(DATE)
const MIN = 60_000

/** Open 09:00–21:00 every day. */
const ALL_WEEK: HoursInput[] = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  opensAt: '09:00',
  closesAt: '21:00',
  isClosed: false,
}))

function at(hhmm: string, localDate = DATE): Date {
  return instantFromLocal(localDate, timeToMinutes(hhmm), TZ)
}

function ms(hhmm: string, localDate = DATE): number {
  return at(hhmm, localDate).getTime()
}

const NOON = at('12:00')

/** The 09:00–21:00 window that contains noon. */
const OPEN: OpenWindow = {
  localDate: DATE,
  openMs: ms('09:00'),
  closeMs: ms('21:00'),
}

function block(over: {
  staffId?: string | null
  from: string
  to: string
}): BlockInput {
  return {
    staffId: over.staffId ?? null,
    startsAt: at(over.from),
    endsAt: at(over.to),
  }
}

function shift(staffId: string, startsAt: string, endsAt: string, weekday = WEEKDAY): StaffHoursInput {
  return { staffId, weekday, startsAt, endsAt }
}

function appointment(over: {
  staffId: string
  from: string
  to: string
  status?: string
  startedAt?: string | null
  expectedMin?: number
}): PlacementAppointment {
  return {
    staffId: over.staffId,
    status: over.status ?? 'confirmed',
    startsAt: at(over.from),
    endsAt: at(over.to),
    startedAt: over.startedAt ? at(over.startedAt) : null,
    expectedMin: over.expectedMin ?? 30,
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   resolveOpenWindow
   ═══════════════════════════════════════════════════════════════════════ */

describe('resolveOpenWindow', () => {
  it('finds the window that contains the instant', () => {
    const win = resolveOpenWindow(ALL_WEEK, NOON, TZ)
    expect(win).not.toBeNull()
    expect(win!.localDate).toBe(DATE)
    expect(win!.openMs).toBe(ms('09:00'))
    expect(win!.closeMs).toBe(ms('21:00'))
  })

  it('is null before opening and after closing', () => {
    expect(resolveOpenWindow(ALL_WEEK, at('08:59'), TZ)).toBeNull()
    expect(resolveOpenWindow(ALL_WEEK, at('21:00'), TZ)).toBeNull()
  })

  it('is null on a day marked closed', () => {
    const closedToday = ALL_WEEK.map((h) =>
      h.weekday === WEEKDAY ? { ...h, isClosed: true } : h,
    )
    expect(resolveOpenWindow(closedToday, NOON, TZ)).toBeNull()
  })

  it('keeps a 00:30 visit on the day the shop OPENED, for a 18:00–01:00 shop', () => {
    // The whole point of returning `localDate` rather than deriving it from the
    // instant: a night's serial numbers have to stay in one unbroken run.
    const lateNight: HoursInput[] = Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      opensAt: '18:00',
      closesAt: '01:00',
      isClosed: false,
    }))
    const win = resolveOpenWindow(lateNight, at('00:30', '2026-08-18'), TZ)
    expect(win).not.toBeNull()
    expect(win!.localDate).toBe('2026-08-17')
    expect(win!.closeMs).toBe(ms('01:00', '2026-08-18'))
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   chairWindow
   ═══════════════════════════════════════════════════════════════════════ */

describe('chairWindow', () => {
  it('gives a chair with no override the shop’s hours', () => {
    const win = chairWindow({ staffId: 'chair-a', window: OPEN, staffHours: [], timezone: TZ })
    expect(win).toEqual({ start: OPEN.openMs, end: OPEN.closeMs })
  })

  it('narrows to the chair’s own shift', () => {
    const win = chairWindow({
      staffId: 'chair-a',
      window: OPEN,
      staffHours: [shift('chair-a', '10:00', '14:00')],
      timezone: TZ,
    })
    expect(win).toEqual({ start: ms('10:00'), end: ms('14:00') })
  })

  it('never lets a chair work while the shutter is down', () => {
    // A staff_hours row wider than the salon's is an intersection, not an
    // extension — otherwise a stale row reopens a closed shop.
    const win = chairWindow({
      staffId: 'chair-a',
      window: OPEN,
      staffHours: [shift('chair-a', '07:00', '23:00')],
      timezone: TZ,
    })
    expect(win).toEqual({ start: OPEN.openMs, end: OPEN.closeMs })
  })

  it('ignores another chair’s row and another weekday’s row', () => {
    const rows = [shift('chair-b', '10:00', '14:00'), shift('chair-a', '10:00', '14:00', (WEEKDAY + 1) % 7)]
    const win = chairWindow({ staffId: 'chair-a', window: OPEN, staffHours: rows, timezone: TZ })
    expect(win).toEqual({ start: OPEN.openMs, end: OPEN.closeMs })
  })

  it('is null when the shift and the opening hours do not meet at all', () => {
    const earlyClose: OpenWindow = { localDate: DATE, openMs: ms('09:00'), closeMs: ms('11:00') }
    const win = chairWindow({
      staffId: 'chair-a',
      window: earlyClose,
      staffHours: [shift('chair-a', '14:00', '18:00')],
      timezone: TZ,
    })
    expect(win).toBeNull()
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   blocks
   ═══════════════════════════════════════════════════════════════════════ */

describe('blockedIntervalsFor', () => {
  it('takes salon-wide blocks and this chair’s blocks, and no others', () => {
    const all = [
      block({ from: '13:00', to: '14:00' }), // whole salon
      block({ staffId: 'chair-a', from: '16:00', to: '16:30' }),
      block({ staffId: 'chair-b', from: '17:00', to: '17:30' }),
    ]
    expect(blockedIntervalsFor('chair-a', all)).toEqual([
      { start: ms('13:00'), end: ms('14:00') },
      { start: ms('16:00'), end: ms('16:30') },
    ])
  })
})

describe('isChairFreeFor', () => {
  const base = {
    staffId: 'chair-a',
    window: OPEN,
    staffHours: [] as StaffHoursInput[],
    blocks: [] as BlockInput[],
    timezone: TZ,
  }

  it('says yes for an ordinary time inside the shop’s hours', () => {
    expect(
      isChairFreeFor({ ...base, startMs: ms('15:00'), endMs: ms('15:45') }),
    ).toBe(true)
  })

  it('refuses a visit overlapping a salon-wide block — the lunch break case', () => {
    // The bug this exists for: `appointments_no_overlap` does NOT include
    // blocks, so without this check the customer is booked into the break and
    // the database says nothing.
    const blocks = [block({ from: '13:00', to: '14:00' })]
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('13:30'), endMs: ms('14:15') })).toBe(false)
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('12:30'), endMs: ms('13:15') })).toBe(false)
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('12:00'), endMs: ms('15:00') })).toBe(false)
  })

  it('refuses a visit overlapping a block on this chair only, and allows it on another', () => {
    const blocks = [block({ staffId: 'chair-a', from: '13:00', to: '14:00' })]
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('13:30'), endMs: ms('14:15') })).toBe(false)
    expect(
      isChairFreeFor({ ...base, staffId: 'chair-b', blocks, startMs: ms('13:30'), endMs: ms('14:15') }),
    ).toBe(true)
  })

  it('allows a visit that merely touches a block — ranges are half-open', () => {
    const blocks = [block({ from: '13:00', to: '14:00' })]
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('14:00'), endMs: ms('14:30') })).toBe(true)
    expect(isChairFreeFor({ ...base, blocks, startMs: ms('12:30'), endMs: ms('13:00') })).toBe(true)
  })

  it('refuses a 20:00 booking for a barber whose staff_hours end at 14:00', () => {
    const staffHours = [shift('chair-a', '10:00', '14:00')]
    expect(isChairFreeFor({ ...base, staffHours, startMs: ms('20:00'), endMs: ms('20:30') })).toBe(false)
    // …and still takes them at a time they are actually on shift.
    expect(isChairFreeFor({ ...base, staffHours, startMs: ms('13:00'), endMs: ms('13:30') })).toBe(true)
    // A visit that starts on shift but ENDS after it is refused too — half a
    // haircut is not a service.
    expect(isChairFreeFor({ ...base, staffHours, startMs: ms('13:45'), endMs: ms('14:15') })).toBe(false)
  })

  it('refuses anything that runs past closing time', () => {
    expect(isChairFreeFor({ ...base, startMs: ms('20:45'), endMs: ms('21:15') })).toBe(false)
    expect(isChairFreeFor({ ...base, startMs: ms('08:45'), endMs: ms('09:15') })).toBe(false)
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   firstFreeStart
   ═══════════════════════════════════════════════════════════════════════ */

describe('firstFreeStart', () => {
  const limit = ms('21:00')

  it('starts immediately when nothing is in the way', () => {
    expect(firstFreeStart([], ms('12:00'), 30 * MIN, limit)).toBe(ms('12:00'))
  })

  it('uses a gap big enough to hold the visit', () => {
    const busy = [
      { start: ms('12:00'), end: ms('12:30') },
      { start: ms('13:00'), end: ms('14:00') },
    ]
    // 12:30–13:00 is exactly 30 minutes, and 30 minutes fit in it.
    expect(firstFreeStart(busy, ms('12:00'), 30 * MIN, limit)).toBe(ms('12:30'))
    // 45 minutes do not, so it goes after the second block.
    expect(firstFreeStart(busy, ms('12:00'), 45 * MIN, limit)).toBe(ms('14:00'))
  })

  it('copes with unsorted and overlapping busy ranges', () => {
    const busy = [
      { start: ms('13:00'), end: ms('14:00') },
      { start: ms('12:00'), end: ms('13:30') },
    ]
    expect(firstFreeStart(busy, ms('12:00'), 30 * MIN, limit)).toBe(ms('14:00'))
  })

  it('returns null rather than running past the limit', () => {
    expect(firstFreeStart([], ms('20:45'), 30 * MIN, limit)).toBeNull()
    expect(firstFreeStart([], ms('20:30'), 30 * MIN, limit)).toBe(ms('20:30'))
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   planWalkIn
   ═══════════════════════════════════════════════════════════════════════ */

describe('planWalkIn', () => {
  const chairs = [{ id: 'chair-a' }, { id: 'chair-b' }]

  function plan(over: {
    staff?: { id: string }[]
    appointments?: PlacementAppointment[]
    blocks?: BlockInput[]
    staffHours?: StaffHoursInput[]
    window?: OpenWindow
    durationMin?: number
    now?: Date
  } = {}) {
    return planWalkIn({
      staff: over.staff ?? chairs,
      appointments: over.appointments ?? [],
      blocks: over.blocks ?? [],
      staffHours: over.staffHours ?? [],
      window: over.window ?? OPEN,
      timezone: TZ,
      durationMin: over.durationMin ?? 30,
      nowMs: (over.now ?? NOON).getTime(),
    })
  }

  it('seats a walk-in now when a chair is empty', () => {
    expect(plan()).toEqual({ staffId: 'chair-a', startsAtMs: ms('12:00') })
  })

  it('picks the chair that frees first', () => {
    const placed = plan({
      appointments: [
        appointment({ staffId: 'chair-a', from: '11:30', to: '13:00' }),
        appointment({ staffId: 'chair-b', from: '11:30', to: '12:20' }),
      ],
    })
    expect(placed).toEqual({ staffId: 'chair-b', startsAtMs: ms('12:20') })
  })

  it('treats an overrunning cut as busy until it can realistically finish', () => {
    // Booked 11:30–12:00 but started at 11:50 with 30 minutes of work: it is not
    // finishing at 12:00, and a walk-in must not be estimated into that chair.
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      appointments: [
        appointment({
          staffId: 'chair-a',
          from: '11:30',
          to: '12:00',
          status: 'in_progress',
          startedAt: '11:50',
          expectedMin: 30,
        }),
      ],
    })
    expect(placed).toEqual({ staffId: 'chair-a', startsAtMs: ms('12:20') })
  })

  it('ignores appointments that no longer hold the chair', () => {
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      appointments: [
        appointment({ staffId: 'chair-a', from: '12:00', to: '13:00', status: 'cancelled_by_customer' }),
      ],
    })
    expect(placed).toEqual({ staffId: 'chair-a', startsAtMs: ms('12:00') })
  })

  /* ── A2/A3: blocks and staff hours ─────────────────────────────────── */

  it('never seats a walk-in inside a salon-wide block', () => {
    const placed = plan({
      blocks: [block({ from: '12:00', to: '12:45' })],
    })
    expect(placed).toEqual({ staffId: 'chair-a', startsAtMs: ms('12:45') })
  })

  it('skips the blocked chair and uses the one that is free', () => {
    const placed = plan({
      blocks: [block({ staffId: 'chair-a', from: '12:00', to: '13:00' })],
    })
    expect(placed).toEqual({ staffId: 'chair-b', startsAtMs: ms('12:00') })
  })

  it('finds the gap between two blocks when it is wide enough', () => {
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      blocks: [
        block({ from: '12:00', to: '12:30' }),
        block({ from: '13:00', to: '14:00' }),
      ],
      durationMin: 30,
    })
    expect(placed).toEqual({ staffId: 'chair-a', startsAtMs: ms('12:30') })
  })

  it('will not hand a walk-in to a barber who has gone home', () => {
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      staffHours: [shift('chair-a', '09:00', '11:30')],
    })
    expect(placed).toBeNull()
  })

  it('gives the walk-in to the chair that is still on shift', () => {
    const placed = plan({
      staffHours: [shift('chair-a', '09:00', '11:30')],
    })
    expect(placed).toEqual({ staffId: 'chair-b', startsAtMs: ms('12:00') })
  })

  it('waits for a chair whose shift has not started yet', () => {
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      staffHours: [shift('chair-a', '14:00', '20:00')],
    })
    expect(placed).toEqual({ staffId: 'chair-a', startsAtMs: ms('14:00') })
  })

  /* ── A4: closing time ──────────────────────────────────────────────── */

  it('refuses a visit that would run past closing time', () => {
    // 20:45 with a 30-minute service and a 21:00 close. The flat 12-hour horizon
    // this used to have said 20:45 was fine and handed out a serial number for a
    // chair that would not exist.
    const placed = plan({ now: at('20:45'), durationMin: 30 })
    expect(placed).toBeNull()
  })

  it('takes the visit that just fits before closing', () => {
    expect(plan({ now: at('20:30'), durationMin: 30 })).toEqual({
      staffId: 'chair-a',
      startsAtMs: ms('20:30'),
    })
  })

  it('is bounded by the chair’s own end of shift, not just the shop’s', () => {
    const placed = plan({
      staff: [{ id: 'chair-a' }],
      staffHours: [shift('chair-a', '09:00', '12:20')],
      durationMin: 30,
    })
    expect(placed).toBeNull()
  })

  it('does not push a walk-in past closing to get round a block', () => {
    const placed = plan({
      now: at('19:45'),
      durationMin: 60,
      blocks: [block({ from: '19:00', to: '20:30' })],
    })
    // 20:30 + 60 min = 21:30, past the 21:00 close, on both chairs.
    expect(placed).toBeNull()
  })
})
