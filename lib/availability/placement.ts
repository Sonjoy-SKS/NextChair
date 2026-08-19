/**
 * Placement — where a visit is actually allowed to go (blueprint §6.2, §6.5).
 *
 * `getSlots` has always honoured `blocks` and `staff_hours`. The WRITE paths did
 * not, which meant the read screen and the write screen disagreed about reality:
 * a customer could be placed inside the owner's declared lunch break, and a
 * barber whose `staff_hours` end at 14:00 could be handed a 20:00 booking. This
 * module is the single implementation all three write paths now share
 * (`leastLoadedEligibleStaff`, `joinWalkInQueue`, `addWalkIn`).
 *
 * ⚠ `blocks` are NOT part of the `appointments_no_overlap` EXCLUDE constraint —
 * they are not appointments. The database will never catch a booking laid on top
 * of a block, so this module is the only thing standing there. That is the
 * opposite of the double-booking story, where the constraint is the mechanism
 * and the app-level check is only for the error message.
 *
 * ⚠ THE RULE: no `new Date()` in this file. Every instant arrives as an
 * argument, which is what makes all of this testable.
 */

import {
  addLocalDays,
  instantFromLocal,
  localDateFor,
  MINUTE_MS,
  timeToMinutes,
  weekdayOfLocalDate,
} from '@/lib/utils/time'
import { isOccupying } from './slots'
import type { BlockInput, HoursInput, Interval, StaffHoursInput } from './types'

/* ══════════════════════════════════════════════════════════════════════════
   Opening windows
   ══════════════════════════════════════════════════════════════════════════ */

/** An opening window resolved to real instants, plus the day it belongs to. */
export type OpenWindow = { localDate: string; openMs: number; closeMs: number }

/**
 * The salon-local opening window that CONTAINS `instant`, or null when the shop
 * is shut at that moment.
 *
 * ⚠ Cross-midnight: at 00:30 the local calendar date has already rolled over,
 * so a shop open 18:00–01:00 is found on YESTERDAY's weekday row with its window
 * extended past 1440. The appointment then belongs to the day the shop opened,
 * which is what keeps a night's serial numbers in one unbroken run.
 */
export function resolveOpenWindow(
  hours: readonly HoursInput[],
  instant: Date,
  timezone: string,
): OpenWindow | null {
  const today = localDateFor(instant, timezone)
  const at = instant.getTime()

  for (const localDate of [today, addLocalDays(today, -1)]) {
    const row = hours.find((h) => h.weekday === weekdayOfLocalDate(localDate))
    if (!row || row.isClosed) continue

    const startMin = timeToMinutes(row.opensAt)
    let endMin = timeToMinutes(row.closesAt)
    if (endMin <= startMin) endMin += 1440

    const openMs = instantFromLocal(localDate, startMin, timezone).getTime()
    const closeMs = instantFromLocal(localDate, endMin, timezone).getTime()
    if (at >= openMs && at < closeMs) return { localDate, openMs, closeMs }
  }
  return null
}

/**
 * When this chair is on shift inside `window`, as real instants.
 *
 * A `staff_hours` row for the window's weekday NARROWS the salon window; no row
 * means the chair keeps the shop's hours. The result is always an intersection,
 * never an extension: a barber cannot work while the shutter is down, whatever
 * their row says. Returns null when the intersection is empty — an off-shift
 * chair, which is not the same as a busy one.
 */
export function chairWindow(input: {
  staffId: string
  window: OpenWindow
  staffHours: readonly StaffHoursInput[]
  timezone: string
}): Interval | null {
  const { staffId, window, staffHours, timezone } = input
  const weekday = weekdayOfLocalDate(window.localDate)
  const override = staffHours.find((h) => h.staffId === staffId && h.weekday === weekday)

  if (!override) return { start: window.openMs, end: window.closeMs }

  const startMin = timeToMinutes(override.startsAt)
  let endMin = timeToMinutes(override.endsAt)
  // Same cross-midnight rule the salon window uses: 18:00–01:00 is one shift.
  if (endMin <= startMin) endMin += 1440

  const start = Math.max(
    window.openMs,
    instantFromLocal(window.localDate, startMin, timezone).getTime(),
  )
  const end = Math.min(
    window.closeMs,
    instantFromLocal(window.localDate, endMin, timezone).getTime(),
  )
  return end > start ? { start, end } : null
}

/* ══════════════════════════════════════════════════════════════════════════
   Blocks
   ══════════════════════════════════════════════════════════════════════════ */

/** The blocks that apply to one chair. `staffId === null` = the whole salon. */
export function blockedIntervalsFor(
  staffId: string,
  blocks: readonly BlockInput[],
): Interval[] {
  const out: Interval[] = []
  for (const block of blocks) {
    if (block.staffId !== null && block.staffId !== staffId) continue
    out.push({ start: block.startsAt.getTime(), end: block.endsAt.getTime() })
  }
  return out
}

/**
 * Can this chair take a visit occupying `[startMs, endMs)`?
 *
 * Appointments are deliberately NOT considered here — they are checked by the
 * database, which is the only place a "free chair" answer survives a race. This
 * answers the two questions the database cannot: is the chair on shift, and has
 * the owner blocked the time out.
 */
export function isChairFreeFor(input: {
  staffId: string
  startMs: number
  endMs: number
  window: OpenWindow
  staffHours: readonly StaffHoursInput[]
  blocks: readonly BlockInput[]
  timezone: string
}): boolean {
  const { staffId, startMs, endMs, window, staffHours, blocks, timezone } = input

  const shift = chairWindow({ staffId, window, staffHours, timezone })
  if (!shift) return false
  if (startMs < shift.start || endMs > shift.end) return false

  // Half-open overlap, the same predicate `tstzrange && tstzrange` uses.
  return !blockedIntervalsFor(staffId, blocks).some(
    (b) => b.start < endMs && b.end > startMs,
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   Walk-in placement
   ══════════════════════════════════════════════════════════════════════════ */

export type PlacementAppointment = {
  staffId: string
  status: string
  startsAt: Date
  endsAt: Date
  startedAt: Date | null
  expectedMin: number
}

export type WalkInPlacement = { staffId: string; startsAtMs: number }

/** How far ahead a walk-in may be pushed before we call the shop full. */
export const PLACEMENT_HORIZON_MIN = 12 * 60

/**
 * Walk forward from `from` until the visit fits between the busy blocks.
 *
 * Gaps count — a 20-minute hole at 11:00 is a real chair, and giving it away is
 * the difference between a queue that moves and a queue that just grows.
 * `busy` may be unsorted and may overlap itself; `limit` is a hard stop.
 */
export function firstFreeStart(
  busy: readonly Interval[],
  from: number,
  durationMs: number,
  limit: number,
): number | null {
  const sorted = [...busy].filter((b) => b.end > from).sort((a, b) => a.start - b.start)
  let at = from
  for (const block of sorted) {
    // The gap before this block is wide enough, and every later block starts
    // later still — so nothing after this can shrink it.
    if (block.start >= at + durationMs) break
    if (block.end > at) at = block.end
  }
  return at + durationMs <= limit ? at : null
}

/**
 * Pick the chair and the earliest instant on it that actually fits — the
 * walk-in's estimated `readyAt`.
 *
 * This is an ESTIMATE, not a lock: two owners tapping Add at the same moment can
 * both compute the same gap. The `appointments_no_overlap` EXCLUDE constraint is
 * what makes the second one lose, and `23P01` is caught and returned as
 * SLOT_TAKEN. This function exists so that outcome is rare, not so it is
 * impossible — an application-level "is it free?" check is a race condition with
 * extra steps (blueprint §4.3).
 *
 * Three things bound the search, and the last two used to be missing:
 *  • PLACEMENT_HORIZON_MIN — past this the shop is simply full;
 *  • the chair's shift (salon hours ∩ staff_hours) — so a walk-in is never
 *    scheduled past closing time, or onto a barber who has gone home;
 *  • the owner's blocks — lunch, prayer, a power cut. The database does not
 *    enforce these, so they are folded into `busy` here.
 *
 * An overrunning in-progress cut is treated as busy until it can realistically
 * finish, so a walk-in is never estimated into a chair that still has scissors
 * in it.
 */
export function planWalkIn(input: {
  staff: readonly { id: string }[]
  appointments: readonly PlacementAppointment[]
  blocks: readonly BlockInput[]
  staffHours: readonly StaffHoursInput[]
  /** The opening window `nowMs` falls inside. Closing time is `window.closeMs`. */
  window: OpenWindow
  timezone: string
  durationMin: number
  nowMs: number
}): WalkInPlacement | null {
  const { staff, appointments, blocks, staffHours, window, timezone, nowMs } = input
  const durationMs = Math.max(1, input.durationMin) * MINUTE_MS
  const horizonEnd = nowMs + PLACEMENT_HORIZON_MIN * MINUTE_MS

  let best: WalkInPlacement | null = null

  for (const chair of staff) {
    const shift = chairWindow({ staffId: chair.id, window, staffHours, timezone })
    if (!shift) continue // off shift today, or the salon is shut around them

    const from = Math.max(nowMs, shift.start)
    const limit = Math.min(shift.end, horizonEnd)
    if (limit <= from) continue

    const busy: Interval[] = blockedIntervalsFor(chair.id, blocks)
    for (const a of appointments) {
      if (a.staffId !== chair.id || !isOccupying(a.status)) continue
      let end = a.endsAt.getTime()
      if (a.status === 'in_progress') {
        const started = (a.startedAt ?? a.startsAt).getTime()
        end = Math.max(end, started + a.expectedMin * MINUTE_MS, nowMs)
      }
      busy.push({ start: a.startsAt.getTime(), end })
    }

    const startMs = firstFreeStart(busy, from, durationMs, limit)
    if (startMs === null) continue
    if (!best || startMs < best.startsAtMs) best = { staffId: chair.id, startsAtMs: startMs }
  }

  return best
}
