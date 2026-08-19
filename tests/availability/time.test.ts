import { describe, expect, it } from 'vitest'
import {
  addLocalDays,
  addMinutes,
  ceilToStep,
  formatAgo,
  formatDuration,
  instantFromLocal,
  localDateFor,
  minutesBetween,
  minutesSinceLocalMidnight,
  minutesToTime,
  timeToMinutes,
  weekdayFor,
  weekdayOfLocalDate,
} from '@/lib/utils/time'

/*
 * Everything the availability engine does with wall clocks goes through these.
 * Asia/Dhaka is UTC+6 with no DST, which is exactly why the expected UTC
 * instants below are readable by eye.
 */

const TZ = 'Asia/Dhaka'

describe('wall clock ↔ minutes', () => {
  it('parses both HH:MM and Postgres’ HH:MM:SS', () => {
    expect(timeToMinutes('09:30')).toBe(570)
    expect(timeToMinutes('09:30:00')).toBe(570)
    expect(timeToMinutes('00:00')).toBe(0)
    expect(timeToMinutes('23:59')).toBe(1439)
  })

  it('wraps minutes past midnight when rendering', () => {
    expect(minutesToTime(570)).toBe('09:30')
    expect(minutesToTime(1500)).toBe('01:00') // 25:00 on the business day's clock
    expect(minutesToTime(1440)).toBe('00:00')
  })
})

describe('instantFromLocal', () => {
  it('converts a salon-local wall clock to the right UTC instant', () => {
    // 10:00 in Dhaka is 04:00 UTC.
    expect(instantFromLocal('2026-08-17', 10 * 60, TZ).toISOString()).toBe(
      '2026-08-17T04:00:00.000Z',
    )
  })

  it('rolls minutes past 1440 into the next calendar day, keeping localDate put', () => {
    // 01:00 the following morning still belongs to the 17th's business day.
    const late = instantFromLocal('2026-08-17', 25 * 60, TZ)
    expect(late.toISOString()).toBe('2026-08-17T19:00:00.000Z')
    expect(localDateFor(late, TZ)).toBe('2026-08-18')
  })

  it('is the inverse of minutesSinceLocalMidnight', () => {
    for (const minutes of [0, 555, 1080, 1455]) {
      const instant = instantFromLocal('2026-08-17', minutes, TZ)
      expect(minutesSinceLocalMidnight(instant, '2026-08-17', TZ)).toBe(minutes)
    }
  })
})

describe('local dates and weekdays', () => {
  it('reads the salon-local calendar date, not the server’s', () => {
    // 20:00 UTC is already the next day in Dhaka (02:00).
    expect(localDateFor(new Date('2026-08-17T20:00:00Z'), TZ)).toBe('2026-08-18')
    expect(localDateFor(new Date('2026-08-17T20:00:00Z'), 'UTC')).toBe('2026-08-17')
  })

  it('agrees with weekdayFor on the same instant', () => {
    const instant = instantFromLocal('2026-08-17', 12 * 60, TZ)
    expect(weekdayOfLocalDate('2026-08-17')).toBe(weekdayFor(instant, TZ))
  })

  it('uses 0 = Sunday, matching salon_hours.weekday', () => {
    expect(weekdayOfLocalDate('2026-08-16')).toBe(0) // Sunday
    expect(weekdayOfLocalDate('2026-08-17')).toBe(1) // Monday
    expect(weekdayOfLocalDate('2026-08-22')).toBe(6) // Saturday
  })

  it('adds days across a month boundary', () => {
    expect(addLocalDays('2026-08-31', 1)).toBe('2026-09-01')
    expect(addLocalDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addLocalDays('2026-08-17', 7)).toBe('2026-08-24')
  })
})

describe('slot grid helpers', () => {
  it('ceils to the salon’s step, leaving exact multiples alone', () => {
    expect(ceilToStep(601, 15)).toBe(615)
    expect(ceilToStep(600, 15)).toBe(600)
    expect(ceilToStep(602, 30)).toBe(630)
  })

  it('adds minutes without touching the input', () => {
    const base = new Date('2026-08-17T04:00:00Z')
    expect(addMinutes(base, 45).toISOString()).toBe('2026-08-17T04:45:00.000Z')
    expect(base.toISOString()).toBe('2026-08-17T04:00:00.000Z')
    expect(minutesBetween(base, addMinutes(base, 45))).toBe(45)
  })
})

describe('display helpers', () => {
  it('is deliberately coarse about “how long ago”, because it admits uncertainty', () => {
    const now = new Date('2026-08-17T12:00:00Z')
    expect(formatAgo(new Date('2026-08-17T11:55:00Z'), now)).toBe('5m')
    expect(formatAgo(new Date('2026-08-17T10:00:00Z'), now)).toBe('2h')
    expect(formatAgo(new Date('2026-08-14T12:00:00Z'), now)).toBe('3d')
    // Never a negative age from clock skew.
    expect(formatAgo(new Date('2026-08-17T12:05:00Z'), now)).toBe('now')
  })

  it('renders durations as h/m', () => {
    expect(formatDuration(95)).toBe('1h 35m')
    expect(formatDuration(45)).toBe('45m')
    expect(formatDuration(120)).toBe('2h')
  })
})
