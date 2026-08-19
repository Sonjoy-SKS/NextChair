import { describe, expect, it } from 'vitest'
import { getSlots } from '@/lib/availability/slots'
import type {
  AppointmentInput,
  BlockInput,
  HoursInput,
  SalonInput,
  StaffHoursInput,
  StaffInput,
} from '@/lib/availability/types'
import {
  instantFromLocal,
  localDateFor,
  timeToMinutes,
  weekdayOfLocalDate,
} from '@/lib/utils/time'

/*
 * Every case in blueprint §7's slot list, plus the cross-midnight and
 * no-staff cases it forgets. `now` is always an explicit argument — nothing in
 * here (or in the engine) ever reads the system clock.
 */

const TZ = 'Asia/Dhaka' // UTC+6, no DST, which is why the ISO strings below are readable.
const DATE = '2026-08-17'
const WEEKDAY = weekdayOfLocalDate(DATE)

const SALON: SalonInput = {
  id: 'salon-1',
  timezone: TZ,
  isOpenNow: true,
  slotStepMin: 15,
  bufferMin: 0,
  minLeadMin: 0,
}

/** A salon-local wall clock on DATE → the real instant. */
function at(hhmm: string, localDate = DATE): Date {
  return instantFromLocal(localDate, timeToMinutes(hhmm), TZ)
}

/** Minutes past local midnight, so `at2('25:00')` is 1 AM the following morning. */
function atMin(minutes: number, localDate = DATE): Date {
  return instantFromLocal(localDate, minutes, TZ)
}

function hours(opensAt: string, closesAt: string, isClosed = false): HoursInput[] {
  return [{ weekday: WEEKDAY, opensAt, closesAt, isClosed }]
}

/** The same window every day of the week, for the tests that cross a date. */
function weeklyHours(opensAt: string, closesAt: string): HoursInput[] {
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    opensAt,
    closesAt,
    isClosed: false,
  }))
}

function chair(id: string, isActive = true): StaffInput {
  return { id, name: id, isActive }
}

function appointment(over: Partial<AppointmentInput> & Pick<AppointmentInput, 'staffId'>) {
  const startsAt = over.startsAt ?? at('11:00')
  const endsAt = over.endsAt ?? at('11:45')
  const full: AppointmentInput = {
    id: over.id ?? 'appt-1',
    staffId: over.staffId,
    status: over.status ?? 'confirmed',
    kind: over.kind ?? 'booking',
    serial: over.serial ?? 1,
    startsAt,
    endsAt,
    startedAt: over.startedAt ?? null,
    completedAt: over.completedAt ?? null,
    expectedMin: over.expectedMin ?? 45,
  }
  return full
}

type Overrides = {
  salon?: Partial<SalonInput>
  staff?: StaffInput[]
  salonHours?: HoursInput[]
  staffHours?: StaffHoursInput[]
  appointments?: AppointmentInput[]
  blocks?: BlockInput[]
  durationMin?: number
  localDate?: string
  now?: Date
}

function run(over: Overrides = {}) {
  return getSlots({
    salon: { ...SALON, ...over.salon },
    staff: over.staff ?? [chair('chair-a')],
    salonHours: over.salonHours ?? hours('10:00', '13:00'),
    staffHours: over.staffHours ?? [],
    appointments: over.appointments ?? [],
    blocks: over.blocks ?? [],
    durationMin: over.durationMin ?? 45,
    localDate: over.localDate ?? DATE,
    now: over.now ?? at('06:00'),
  })
}

/** Slot instants rendered back as salon-local `HH:MM`, which is what a human reads. */
function localTimes(day: ReturnType<typeof run>): string[] {
  return day.slots.map((slot) => {
    const d = new Date(slot.time)
    // +6h, formatted by hand so the assertion does not depend on Intl output.
    const shifted = new Date(d.getTime() + 6 * 60 * 60 * 1000)
    const h = String(shifted.getUTCHours()).padStart(2, '0')
    const m = String(shifted.getUTCMinutes()).padStart(2, '0')
    return `${h}:${m}`
  })
}

describe('getSlots', () => {
  it('returns nothing and says so when the salon is closed that weekday', () => {
    const day = run({ salonHours: hours('10:00', '13:00', true) })
    expect(day.slots).toEqual([])
    // isClosed lets the UI say "closed today" instead of the much worse "no slots".
    expect(day.isClosed).toBe(true)
    expect(day.localDate).toBe(DATE)
  })

  it('treats a missing hours row as closed, not as open all day', () => {
    const day = run({ salonHours: [] })
    expect(day.slots).toEqual([])
    expect(day.isClosed).toBe(true)
  })

  it('10:00–13:00, 45 min service, step 15 → 10:00…12:15, not 12:30', () => {
    const day = run()
    expect(day.isClosed).toBe(false)
    expect(localTimes(day)).toEqual([
      '10:00',
      '10:15',
      '10:30',
      '10:45',
      '11:00',
      '11:15',
      '11:30',
      '11:45',
      '12:00',
      '12:15',
    ])
    expect(localTimes(day)).not.toContain('12:30')
  })

  it('adds salon.bufferMin to the service duration', () => {
    // 45 + 5 = 50 minutes, so the last start that still fits before 13:00 is 12:00.
    const day = run({ salon: { bufferMin: 5 } })
    expect(localTimes(day).at(-1)).toBe('12:00')
  })

  it('never overlaps an existing 11:00–11:45 appointment on the only chair', () => {
    const day = run({
      appointments: [appointment({ staffId: 'chair-a' })],
    })
    const times = localTimes(day)
    for (const blocked of ['10:30', '10:45', '11:00', '11:15', '11:30']) {
      expect(times).not.toContain(blocked)
    }
    // 10:15 ends exactly at 11:00. Half-open intervals: touching is not overlapping.
    expect(times).toContain('10:15')
    expect(times).toContain('11:45')
  })

  it('keeps the slot when one of two chairs is busy, with only the free chair', () => {
    const day = run({
      staff: [chair('chair-a'), chair('chair-b')],
      appointments: [appointment({ staffId: 'chair-a' })],
    })
    const eleven = day.slots.find((s) => s.time === at('11:00').toISOString())
    expect(eleven).toBeDefined()
    expect(eleven?.staffIds).toEqual(['chair-b'])

    // A time nobody is busy at lists both chairs.
    const ten = day.slots.find((s) => s.time === at('10:00').toISOString())
    expect(ten?.staffIds).toEqual(['chair-a', 'chair-b'])
  })

  it('drops slots inside minLeadMin: now 09:50 + 30 min lead → no 10:00, yes 10:30', () => {
    const times = localTimes(run({ salon: { minLeadMin: 30 }, now: at('09:50') }))
    expect(times).not.toContain('10:00')
    expect(times).not.toContain('10:15') // 10:15 is still inside the lead window
    expect(times[0]).toBe('10:30')
  })

  it('does not let a cancelled appointment block its old slot', () => {
    for (const status of ['cancelled_by_customer', 'cancelled_by_salon', 'no_show', 'completed']) {
      const times = localTimes(
        run({ appointments: [appointment({ staffId: 'chair-a', status })] }),
      )
      expect(times, `status ${status} must free the chair`).toContain('11:00')
    }
  })

  it('blocks the chair for pending, confirmed and in_progress alike', () => {
    for (const status of ['pending', 'confirmed', 'in_progress']) {
      const times = localTimes(
        run({ appointments: [appointment({ staffId: 'chair-a', status })] }),
      )
      expect(times, `status ${status} must hold the chair`).not.toContain('11:00')
    }
  })

  it('removes every slot overlapping a 12:00–12:30 block', () => {
    const times = localTimes(
      run({
        blocks: [{ staffId: 'chair-a', startsAt: at('12:00'), endsAt: at('12:30') }],
      }),
    )
    for (const blocked of ['11:30', '11:45', '12:00', '12:15']) {
      expect(times).not.toContain(blocked)
    }
    expect(times.at(-1)).toBe('11:15')
  })

  it('applies a salon-wide block (staffId null) to every chair', () => {
    const day = run({
      staff: [chair('chair-a'), chair('chair-b')],
      blocks: [{ staffId: null, startsAt: at('12:00'), endsAt: at('12:30') }],
    })
    expect(localTimes(day)).not.toContain('12:00')
    expect(day.slots.at(-1)?.staffIds).toEqual(['chair-a', 'chair-b'])
  })

  it('prefers staff_hours over salon_hours when the chair has its own shift', () => {
    const day = run({
      staffHours: [{ staffId: 'chair-a', weekday: WEEKDAY, startsAt: '11:00', endsAt: '13:00' }],
    })
    expect(localTimes(day)[0]).toBe('11:00')
  })

  it('returns nothing when no chair is active', () => {
    const day = run({ staff: [chair('chair-a', false)] })
    expect(day.slots).toEqual([])
    // Not "closed" — the salon is open, it just has nobody to cut hair.
    expect(day.isClosed).toBe(false)
  })

  it('returns nothing when the staff list is empty', () => {
    expect(run({ staff: [] }).slots).toEqual([])
  })

  it('keeps cross-midnight slots on the localDate that owns them', () => {
    // Open 18:00 until 01:00: closing is EARLIER on the wall clock but belongs
    // to the same salon-local date.
    const opts: Overrides = { salonHours: weeklyHours('18:00', '01:00'), durationMin: 45 }
    const today = run(opts)
    const times = localTimes(today)

    expect(times[0]).toBe('18:00')
    // The last start that still finishes by 01:00 is 00:15 — after midnight on
    // the wall clock, still part of DATE's business day.
    expect(times.at(-1)).toBe('00:15')
    expect(today.localDate).toBe(DATE)
    expect(today.slots.at(-1)?.time).toBe(atMin(24 * 60 + 15).toISOString())

    // …and the NEXT day's grid must not re-emit it, nor start before 18:00.
    const tomorrow = run({ ...opts, localDate: '2026-08-18' })
    const tomorrowTimes = tomorrow.slots.map((s) => s.time)
    expect(tomorrowTimes).not.toContain(today.slots.at(-1)?.time)
    expect(localTimes(tomorrow)[0]).toBe('18:00')
    expect(localDateFor(new Date(tomorrowTimes[0]), TZ)).toBe('2026-08-18')
  })

  it('emits ISO instants in ascending order', () => {
    const day = run({ staff: [chair('chair-b'), chair('chair-a')] })
    const millis = day.slots.map((s) => new Date(s.time).getTime())
    expect(millis).toEqual([...millis].sort((a, b) => a - b))
    expect(day.slots[0].time).toBe(at('10:00').toISOString())
    expect(day.slots.every((s) => s.staffIds.length > 0)).toBe(true)
  })

  it('returns nothing when the requested service is longer than the day', () => {
    expect(run({ durationMin: 600 }).slots).toEqual([])
  })
})
