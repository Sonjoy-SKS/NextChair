import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'
import { toBnDigits, translate, type Locale } from '@/lib/i18n'

export const MINUTE_MS = 60_000
export const HOUR_MS = 3_600_000
export const DAY_MS = 86_400_000

/**
 * Salon-local calendar date, `YYYY-MM-DD`. This is what `appointments.localDate`
 * stores, and it is why a salon open past midnight does not spill its bookings
 * into the wrong day.
 */
export function localDateFor(instant: Date, timezone: string): string {
  return formatInTimeZone(instant, timezone, 'yyyy-MM-dd')
}

/** 0 = Sunday … 6 = Saturday, matching JS `getDay()` and `salon_hours.weekday`. */
export function weekdayFor(instant: Date, timezone: string): number {
  return toZonedTime(instant, timezone).getDay()
}

/** Weekday of a `YYYY-MM-DD` local date string, with no timezone round-trip. */
export function weekdayOfLocalDate(localDate: string): number {
  const [y, m, d] = localDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** `'09:30'` / `'09:30:00'` → 570. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** 570 → `'09:30'`. Minutes past 24h wrap, so 1500 → `'01:00'`. */
export function minutesToTime(minutes: number): string {
  const wrapped = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(wrapped / 60)
  const m = wrapped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * A salon-local wall clock time on a salon-local date → the real UTC instant.
 * `minutes` may exceed 1440 for a shop that closes after midnight; the extra
 * rolls into the next calendar day while `localDate` stays put.
 */
export function instantFromLocal(localDate: string, minutes: number, timezone: string): Date {
  const dayOffset = Math.floor(minutes / 1440)
  const [y, m, d] = localDate.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d + dayOffset))
  const wall = `${formatDatePart(base)} ${minutesToTime(minutes)}:00`
  return fromZonedTime(wall, timezone)
}

function formatDatePart(utcMidnight: Date): string {
  const y = utcMidnight.getUTCFullYear()
  const m = String(utcMidnight.getUTCMonth() + 1).padStart(2, '0')
  const d = String(utcMidnight.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Minutes since salon-local midnight of `localDate`. Can exceed 1440. */
export function minutesSinceLocalMidnight(
  instant: Date,
  localDate: string,
  timezone: string,
): number {
  const midnight = instantFromLocal(localDate, 0, timezone)
  return Math.round((instant.getTime() - midnight.getTime()) / MINUTE_MS)
}

/** `YYYY-MM-DD` + n days, calendar-safe. */
export function addLocalDays(localDate: string, days: number): string {
  const [y, m, d] = localDate.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days))
  return formatDatePart(next)
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE_MS)
}

export function ceilToStep(minutes: number, step: number): number {
  return Math.ceil(minutes / step) * step
}

// ── display ────────────────────────────────────────────────────────────

/** `4:30 PM` in the salon's timezone, not the device's. */
export function formatClock(instant: Date, timezone: string, locale: Locale = 'en'): string {
  const out = formatInTimeZone(instant, timezone, 'h:mm a')
  return locale === 'bn' ? toBnDigits(out) : out
}

/** `'09:30'` → `9:30 AM`, without needing a date. */
export function formatWallClock(time: string, locale: Locale = 'en'): string {
  const minutes = timeToMinutes(time)
  const h24 = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  const suffix = h24 < 12 ? 'AM' : 'PM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const out = `${h12}:${String(m).padStart(2, '0')} ${suffix}`
  return locale === 'bn' ? toBnDigits(out) : out
}

export function formatDayLabel(
  localDate: string,
  timezone: string,
  locale: Locale = 'en',
): string {
  const instant = instantFromLocal(localDate, 12 * 60, timezone)
  const out = formatInTimeZone(instant, timezone, 'EEE d MMM')
  return locale === 'bn' ? toBnDigits(out) : out
}

export function formatDateTime(
  instant: Date,
  timezone: string,
  locale: Locale = 'en',
): string {
  const out = formatInTimeZone(instant, timezone, 'EEE d MMM, h:mm a')
  return locale === 'bn' ? toBnDigits(out) : out
}

/**
 * Compact "how long ago" for the stale badge: `5m`, `2h`, `3d`.
 * Deliberately coarse — this exists to admit uncertainty, not to be precise.
 */
export function formatAgo(from: Date, now: Date, locale: Locale = 'en'): string {
  const mins = Math.max(0, Math.round((now.getTime() - from.getTime()) / MINUTE_MS))

  // The UNIT comes from the dictionary, not from a template literal here.
  // Bangla-ising only the digits of a hardcoded `${n}h` produced `১২h` — a
  // Bangla numeral welded to a Latin unit, in the middle of a Bangla sentence.
  // `WaitBadge` already used these keys correctly; this was the one formatter
  // that bypassed them.
  if (mins < 1) return translate(locale, 'time.now')
  if (mins < 60) return translate(locale, 'time.minShort', { n: localiseNumber(mins, locale) })
  if (mins < 60 * 24) {
    return translate(locale, 'time.hourShort', { n: localiseNumber(Math.floor(mins / 60), locale) })
  }
  return translate(locale, 'time.dayShort', {
    n: localiseNumber(Math.floor(mins / (60 * 24)), locale),
  })
}

/** Digits only — the surrounding words are the dictionary's job. */
function localiseNumber(value: number, locale: Locale): string {
  return locale === 'bn' ? toBnDigits(value) : String(value)
}

/** `95` → `1h 35m`. Used for day totals and long queues. */
export function formatDuration(minutes: number, locale: Locale = 'en'): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  // Same reasoning as formatAgo: units are translated, digits are localised.
  if (h === 0) return translate(locale, 'time.minShort', { n: localiseNumber(m, locale) })
  if (m === 0) return translate(locale, 'time.hourShort', { n: localiseNumber(h, locale) })
  return translate(locale, 'time.hourMin', {
    h: localiseNumber(h, locale),
    m: localiseNumber(m, locale),
  })
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MINUTE_MS)
}
