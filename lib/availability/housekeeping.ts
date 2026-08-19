/**
 * Lazy housekeeping — blueprint §6.7.
 *
 * Vercel Hobby runs cron AT MOST ONCE A DAY, anywhere inside the scheduled
 * hour, UTC only. So core logic can never live in a cron job. These three rules
 * run lazily on read — from the live path and the owner's today board — and are
 * therefore written to be cheap and idempotent: each one is a single UPDATE
 * whose WHERE clause pins the source status, so running it twice is a no-op.
 *
 * `now` is an argument here too. The SQL takes it as a parameter instead of
 * calling `now()`, so a test can freeze the clock through the database.
 */

import { sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { assertTransition } from '@/lib/actions/status'
import { NO_SHOW_GRACE_MIN, STALE_IN_PROGRESS_MIN } from './constants'

export type HousekeepingResult = {
  /** Forgotten `in_progress` rows auto-completed. */
  completed: number
  /** `pending` rows whose start time came and went. */
  expired: number
  /** `confirmed` rows that never showed up. */
  noShows: number
}

/**
 * The expected length of a visit: the sum of its item snapshots, falling back
 * to the booked window when a row has no items (walk-ins added in a hurry).
 */
const EXPECTED_MIN = sql`COALESCE(
  (SELECT SUM(i.duration_min_snapshot)::int
     FROM appointment_items i
    WHERE i.appointment_id = a.id),
  CEIL(EXTRACT(EPOCH FROM (a.ends_at - a.starts_at)) / 60)::int)`

async function countUpdated(statement: SQL): Promise<number> {
  const result = await db.execute<{ id: string }>(statement)
  return result.rows.length
}

const NOTHING: HousekeepingResult = { completed: 0, expired: 0, noShows: 0 }

/** `salonIds === null` = every salon (the daily cron path). */
async function housekeep(
  salonIds: readonly string[] | null,
  now: Date,
): Promise<HousekeepingResult> {
  if (salonIds !== null && salonIds.length === 0) return NOTHING

  // One `IN (…)` rather than one call per salon: the statement count is three
  // whether the caller hands over one salon id or fifty, and `appointments`
  // is indexed on `salon_id` either way.
  const scope =
    salonIds === null
      ? sql`TRUE`
      : sql`a.salon_id IN (${sql.join(
          salonIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})`

  // Every status write in this app goes through the state machine. These are
  // bulk UPDATEs rather than row-by-row writes, so the assertion is made once
  // per rule — the WHERE clause pins `status` to exactly the `from` state
  // asserted here, which makes the two equivalent.
  assertTransition('in_progress', 'completed', 'system')
  assertTransition('pending', 'cancelled_by_salon', 'system')
  assertTransition('confirmed', 'no_show', 'system')

  // 1. An `in_progress` row older than STALE_IN_PROGRESS_MIN was forgotten, not
  //    still running. Complete it at the time it *should* have finished, never
  //    at `now` — otherwise every abandoned row poisons the duration history
  //    that a future wait-time estimator learns from.
  const completed = await countUpdated(sql`
    UPDATE appointments a
       SET status = 'completed',
           completed_at = COALESCE(a.started_at, a.starts_at)
                        + make_interval(mins => ${EXPECTED_MIN}),
           updated_at = ${now}::timestamptz
     WHERE ${scope}
       AND a.status = 'in_progress'
       AND COALESCE(a.started_at, a.starts_at)
           < ${now}::timestamptz - make_interval(mins => ${STALE_IN_PROGRESS_MIN}::int)
    RETURNING a.id::text AS id
  `)

  // 2. A `pending` booking the owner never accepted, whose start time has
  //    passed, is dead. It must stop holding the chair in the exclusion
  //    constraint so someone else can have the slot.
  const expired = await countUpdated(sql`
    UPDATE appointments a
       SET status = 'cancelled_by_salon',
           cancel_reason = 'expired',
           updated_at = ${now}::timestamptz
     WHERE ${scope}
       AND a.status = 'pending'
       AND a.starts_at < ${now}::timestamptz
    RETURNING a.id::text AS id
  `)

  // 3. A `confirmed` booking whose window ended more than NO_SHOW_GRACE_MIN ago
  //    and that was never started: nobody came.
  const noShows = await countUpdated(sql`
    UPDATE appointments a
       SET status = 'no_show',
           updated_at = ${now}::timestamptz
     WHERE ${scope}
       AND a.status = 'confirmed'
       AND a.started_at IS NULL
       AND a.ends_at < ${now}::timestamptz - make_interval(mins => ${NO_SHOW_GRACE_MIN}::int)
    RETURNING a.id::text AS id
  `)

  return { completed, expired, noShows }
}

/** Called on the read path for one salon: the live board and the owner board. */
export async function runLazyHousekeeping(
  salonId: string,
  now: Date,
): Promise<HousekeepingResult> {
  return housekeep([salonId], now)
}

/**
 * The same sweep for a whole page of salons at once — the `/home` nearby list.
 *
 * Three UPDATEs total, not three per salon, which is what makes it affordable on
 * a screen that polls. Callers pass the ids they are ABOUT to read, and must do
 * it before that read or the board shows the rows housekeeping was going to
 * clear (blueprint §6.7).
 */
export async function runLazyHousekeepingForSalons(
  salonIds: readonly string[],
  now: Date,
): Promise<HousekeepingResult> {
  return housekeep(salonIds, now)
}

/** The once-a-day cron sweep. Three statements, whatever the number of salons. */
export async function runHousekeepingForAll(now: Date): Promise<HousekeepingResult> {
  return housekeep(null, now)
}
