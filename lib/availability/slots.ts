/**
 * Slot generation — blueprint §6.2.
 *
 * ⚠ THE RULE: no `new Date()` anywhere in this file. `now` is an argument.
 * That is what makes the engine testable and what stops a timezone bug from
 * being undebuggable.
 */

import {
  ceilToStep,
  instantFromLocal,
  MINUTE_MS,
  timeToMinutes,
  weekdayOfLocalDate,
} from '@/lib/utils/time'
import type {
  AppointmentInput,
  BlockInput,
  HoursInput,
  Interval,
  SalonInput,
  Slot,
  SlotDay,
  StaffHoursInput,
  StaffInput,
} from './types'

/**
 * The statuses that hold a chair. Identical to the set in the database's
 * partial EXCLUDE constraint — if these ever diverge the app and the database
 * disagree about what "free" means, and the database wins.
 */
export const OCCUPYING_STATUSES = ['pending', 'confirmed', 'in_progress'] as const

export function isOccupying(status: string): boolean {
  return (OCCUPYING_STATUSES as readonly string[]).includes(status)
}

/** Half-open interval subtraction: `window − busy[]`. Blueprint's `free[]`. */
export function subtractIntervals(window: Interval, busy: readonly Interval[]): Interval[] {
  let free: Interval[] = [window]
  for (const b of busy) {
    if (b.end <= b.start) continue
    const next: Interval[] = []
    for (const f of free) {
      // No overlap → the free piece survives whole.
      if (b.end <= f.start || b.start >= f.end) {
        next.push(f)
        continue
      }
      if (b.start > f.start) next.push({ start: f.start, end: b.start })
      if (b.end < f.end) next.push({ start: b.end, end: f.end })
    }
    free = next
  }
  return free
}

function containedInSomeFreeInterval(
  start: number,
  end: number,
  free: readonly Interval[],
): boolean {
  return free.some((f) => start >= f.start && end <= f.end)
}

/**
 * A salon-local opening window in minutes since local midnight of `localDate`.
 *
 * ⚠ Cross-midnight: a shop open 18:00–01:00 stores `closesAt` EARLIER than
 * `opensAt` in wall-clock terms. Closing belongs to the same `localDate`, so we
 * add 1440. `instantFromLocal` already understands minutes > 1440, and the
 * slots it produces still belong to this `localDate` — they never spill into
 * the next day's grid.
 */
function windowMinutes(opensAt: string, closesAt: string): { start: number; end: number } {
  const start = timeToMinutes(opensAt)
  let end = timeToMinutes(closesAt)
  if (end <= start) end += 1440
  return { start, end }
}

export type GetSlotsInput = {
  salon: SalonInput
  staff: StaffInput[]
  salonHours: HoursInput[]
  staffHours: StaffHoursInput[]
  /** Caller passes ALL statuses; this function filters to the occupying ones. */
  appointments: AppointmentInput[]
  blocks: BlockInput[]
  /** Σ of the chosen services' durations. `salon.bufferMin` is added in here. */
  durationMin: number
  /** `YYYY-MM-DD`, salon-local. */
  localDate: string
  now: Date
}

export function getSlots(input: GetSlotsInput): SlotDay {
  const { salon, staff, salonHours, staffHours, appointments, blocks, localDate, now } = input
  const tz = salon.timezone
  const weekday = weekdayOfLocalDate(localDate)

  const salonHour = salonHours.find((h) => h.weekday === weekday)

  // A missing row is a closed day, not an all-day-open day. The UI says
  // "closed today" rather than the much worse "no slots".
  if (!salonHour || salonHour.isClosed) {
    return { localDate, slots: [], isClosed: true }
  }

  const duration = input.durationMin + salon.bufferMin
  const step = salon.slotStepMin > 0 ? salon.slotStepMin : 15
  const activeStaff = staff.filter((s) => s.isActive)

  if (duration <= 0 || activeStaff.length === 0) {
    return { localDate, slots: [], isClosed: false }
  }

  const occupying = appointments.filter((a) => isOccupying(a.status))
  const durationMs = duration * MINUTE_MS
  const earliestAllowed = now.getTime() + salon.minLeadMin * MINUTE_MS

  // instant (ms) → the chairs that could take it.
  const byTime = new Map<number, string[]>()

  for (const chair of activeStaff) {
    const override = staffHours.find((h) => h.staffId === chair.id && h.weekday === weekday)
    const { start: startMin, end: endMin } = override
      ? windowMinutes(override.startsAt, override.endsAt)
      : windowMinutes(salonHour.opensAt, salonHour.closesAt)

    const windowStart = instantFromLocal(localDate, startMin, tz).getTime()
    const windowEnd = instantFromLocal(localDate, endMin, tz).getTime()
    if (windowEnd <= windowStart) continue

    const busy: Interval[] = []
    for (const appt of occupying) {
      if (appt.staffId !== chair.id) continue
      busy.push({ start: appt.startsAt.getTime(), end: appt.endsAt.getTime() })
    }
    for (const block of blocks) {
      // staffId === null means the whole salon is blocked (power cut, lunch).
      if (block.staffId !== null && block.staffId !== chair.id) continue
      busy.push({ start: block.startsAt.getTime(), end: block.endsAt.getTime() })
    }

    const free = subtractIntervals({ start: windowStart, end: windowEnd }, busy)
    if (free.length === 0) continue

    for (let t = ceilToStep(startMin, step); t <= endMin; t += step) {
      const slotStart = instantFromLocal(localDate, t, tz).getTime()
      const slotEnd = slotStart + durationMs
      if (slotEnd > windowEnd) break
      if (slotStart < earliestAllowed) continue // salon.minLeadMin
      if (!containedInSomeFreeInterval(slotStart, slotEnd, free)) continue

      const chairs = byTime.get(slotStart)
      if (chairs) chairs.push(chair.id)
      else byTime.set(slotStart, [chair.id])
    }
  }

  // Grouped by TIME, not by staff: the customer picks a time and the server
  // picks the chair. "Choose your barber" is a phase-4 feature.
  const slots: Slot[] = [...byTime.entries()]
    .sort(([a], [b]) => a - b)
    .map(([time, staffIds]) => ({ time: new Date(time).toISOString(), staffIds }))

  return { localDate, slots, isClosed: false }
}
