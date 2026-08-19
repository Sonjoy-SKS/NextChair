/**
 * Nearby search — blueprint §6.4.
 *
 * TWO queries, always. 50 salons within 3 km cost the same number of round
 * trips as 1 salon: one query for the salons + their price/rating aggregates,
 * one batched query for everything `getLiveStatus` needs, then the ranking runs
 * in memory. A loop of per-salon queries is the single easiest way to make this
 * screen unusable on mobile data, so it is structurally impossible here.
 *
 * `now` is still an argument — the SQL takes it as a parameter rather than
 * calling `now()`, so a test can freeze time end to end.
 */

import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { runLazyHousekeepingForSalons } from './housekeeping'
import { getLiveStatus } from './live'
import {
  DEFAULT_RADIUS_M,
  MAX_RADIUS_M,
  MIN_RADIUS_M,
  WALK_SPEED_M_PER_MIN,
} from './constants'
import type {
  AppointmentInput,
  HoursInput,
  NearbySalon,
  NearbySort,
  StaffInput,
} from './types'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

/** The window of appointments the live board can possibly care about. */
const LIVE_WINDOW_HOURS = 12

export type FindNearbySalonsInput = {
  lat: number
  lng: number
  radiusM: number
  sort: NearbySort
  now: Date
  limit?: number
}

type SalonRow = {
  id: string
  slug: string
  name: string
  area: string | null
  city: string | null
  cover_image_url: string | null
  phone: string | null
  lat: number
  lng: number
  timezone: string
  is_open_now: boolean
  slot_step_min: number
  buffer_min: number
  min_lead_min: number
  distance_m: number
  from_price_minor: number | null
  rating_avg: number | null
  rating_count: number
}

type LiveRow = {
  salon_id: string
  staff: StaffJson[]
  hours: HoursJson[]
  appointments: ApptJson[]
  last_activity_at: string | null
}

type StaffJson = { id: string; name: string; isActive: boolean }
type HoursJson = { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }
type ApptJson = {
  id: string
  staffId: string
  status: string
  kind: 'booking' | 'walkin'
  serial: number
  startsAt: string
  endsAt: string
  startedAt: string | null
  completedAt: string | null
  expectedMin: number
}

/** `to_char` rather than the driver's date handling, so the string is unambiguous UTC. */
function isoUtc(column: string) {
  return sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
}

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value)
}

export async function findNearbySalons(input: FindNearbySalonsInput): Promise<NearbySalon[]> {
  const { lat, lng, sort, now } = input
  const radiusM = clamp(input.radiusM || DEFAULT_RADIUS_M, MIN_RADIUS_M, MAX_RADIUS_M)
  const limit = clamp(input.limit ?? DEFAULT_LIMIT, 1, MAX_LIMIT)

  /*
   * QUERY 1 — the salons, with the cheapest price and the rating rolled in.
   *
   * ⚠ GEO ORDER: `ll_to_earth(LATITUDE, LONGITUDE)` — latitude first. This is
   * the OPPOSITE of PostGIS's `ST_MakePoint(lng, lat)` that the blueprint's
   * query uses. Getting this backwards puts every Dhaka salon in the Indian
   * Ocean, and it fails silently. Everywhere else in this codebase a point is
   * `{ lat, lng }`; only these two SQL calls take the pair positionally.
   *
   * `earth_box` is the bounding-box prefilter that can use the functional GiST
   * index `salons_earth_gix`; the second `earth_distance` predicate trims the
   * corners of that box back to a true circle.
   */
  const origin = sql`ll_to_earth(${lat}::float8, ${lng}::float8)`
  const point = sql`ll_to_earth(s.lat, s.lng)`
  const distance = sql`earth_distance(${point}, ${origin})`

  const salonRows = await db.execute<SalonRow>(sql`
    SELECT s.id::text            AS id,
           s.slug                AS slug,
           s.name                AS name,
           s.area                AS area,
           s.city                AS city,
           s.cover_image_url     AS cover_image_url,
           s.phone               AS phone,
           s.lat                 AS lat,
           s.lng                 AS lng,
           s.timezone            AS timezone,
           s.is_open_now         AS is_open_now,
           s.slot_step_min       AS slot_step_min,
           s.buffer_min          AS buffer_min,
           s.min_lead_min        AS min_lead_min,
           ${distance}           AS distance_m,
           (SELECT MIN(sv.price_minor)
              FROM services sv
             WHERE sv.salon_id = s.id AND sv.is_active) AS from_price_minor,
           (SELECT AVG(r.rating)::float8
              FROM reviews r
             WHERE r.salon_id = s.id)                   AS rating_avg,
           (SELECT COUNT(*)::int
              FROM reviews r
             WHERE r.salon_id = s.id)                   AS rating_count
      FROM salons s
     WHERE s.status = 'active'
       AND s.lat IS NOT NULL
       AND s.lng IS NOT NULL
       AND earth_box(${origin}, ${radiusM}::float8) @> ${point}
       AND ${distance} <= ${radiusM}::float8
     ORDER BY distance_m ASC
     LIMIT ${limit}
  `)

  const salons = salonRows.rows
  if (salons.length === 0) return []

  /*
   * HOUSEKEEPING — blueprint §6.7 says the live path sweeps, and this was the
   * one `getLiveStatus` caller that did not. Vercel Hobby runs cron at most once
   * a day, so `/home` was reading (and ranking on) `in_progress` rows forgotten
   * four hours ago and `pending` rows whose start time came and went.
   *
   * It runs BATCHED and BEFORE query 2, both deliberately. Batched: three
   * UPDATEs for the whole page rather than three per salon, which is what makes
   * this affordable on a screen polled every 20 s — the per-salon loop would be
   * 150 statements for a full page and was the reason to leave it out. Before:
   * the sweep has to be visible to the read it is protecting, or the board shows
   * exactly the rows that were about to be cleared.
   */
  const salonIds = salons.map((s) => s.id)
  await runLazyHousekeepingForSalons(salonIds, now)

  /*
   * QUERY 2 — every input `getLiveStatus` needs, for ALL of those salons at
   * once, aggregated into JSON per salon. One round trip, not one per salon.
   */
  const ids = sql.join(
    salonIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  )
  const windowStart = new Date(now.getTime() - LIVE_WINDOW_HOURS * 3_600_000)
  const windowEnd = new Date(now.getTime() + LIVE_WINDOW_HOURS * 3_600_000)

  const liveRows = await db.execute<LiveRow>(sql`
    SELECT s.id::text AS salon_id,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', st.id::text, 'name', st.name, 'isActive', st.is_active)
                      ORDER BY st.sort_order, st.name)
               FROM staff st
              WHERE st.salon_id = s.id AND st.is_active
           ), '[]'::json) AS staff,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'weekday', sh.weekday,
                      'opensAt', sh.opens_at::text,
                      'closesAt', sh.closes_at::text,
                      'isClosed', sh.is_closed))
               FROM salon_hours sh
              WHERE sh.salon_id = s.id
           ), '[]'::json) AS hours,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', a.id::text,
                      'staffId', a.staff_id::text,
                      'status', a.status::text,
                      'kind', a.kind::text,
                      'serial', a.serial,
                      'startsAt', ${isoUtc('a.starts_at')},
                      'endsAt', ${isoUtc('a.ends_at')},
                      'startedAt', ${isoUtc('a.started_at')},
                      'completedAt', ${isoUtc('a.completed_at')},
                      'expectedMin', COALESCE(
                        (SELECT SUM(i.duration_min_snapshot)::int
                           FROM appointment_items i
                          WHERE i.appointment_id = a.id),
                        CEIL(EXTRACT(EPOCH FROM (a.ends_at - a.starts_at)) / 60)::int)))
               FROM appointments a
              WHERE a.salon_id = s.id
                AND a.status IN ('pending', 'confirmed', 'in_progress')
                AND a.ends_at > ${windowStart}
                AND a.starts_at < ${windowEnd}
           ), '[]'::json) AS appointments,
           (SELECT ${isoUtc('MAX(GREATEST(a.started_at, a.completed_at))')}
              FROM appointments a
             WHERE a.salon_id = s.id
               AND (a.started_at IS NOT NULL OR a.completed_at IS NOT NULL)
           ) AS last_activity_at
      FROM salons s
     WHERE s.id IN (${ids})
  `)

  const liveById = new Map<string, LiveRow>()
  for (const row of liveRows.rows) liveById.set(row.salon_id, row)

  const results: NearbySalon[] = salons.map((row) => {
    const bundle = liveById.get(row.id)
    const staff: StaffInput[] = (bundle?.staff ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      isActive: s.isActive,
    }))
    const salonHours: HoursInput[] = (bundle?.hours ?? []).map((h) => ({
      weekday: h.weekday,
      opensAt: h.opensAt,
      closesAt: h.closesAt,
      isClosed: h.isClosed,
    }))
    const appointments: AppointmentInput[] = (bundle?.appointments ?? []).map((a) => ({
      id: a.id,
      staffId: a.staffId,
      status: a.status,
      kind: a.kind,
      serial: a.serial,
      startsAt: new Date(a.startsAt),
      endsAt: new Date(a.endsAt),
      startedAt: toDate(a.startedAt),
      completedAt: toDate(a.completedAt),
      expectedMin: a.expectedMin,
    }))

    const live = getLiveStatus({
      salon: {
        id: row.id,
        timezone: row.timezone,
        isOpenNow: row.is_open_now,
        slotStepMin: row.slot_step_min,
        bufferMin: row.buffer_min,
        minLeadMin: row.min_lead_min,
      },
      staff,
      salonHours,
      appointments,
      lastActivityAt: toDate(bundle?.last_activity_at ?? null),
      now,
    })

    const distanceM = Math.round(Number(row.distance_m))

    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      area: row.area,
      city: row.city,
      coverImageUrl: row.cover_image_url,
      phone: row.phone,
      lat: Number(row.lat),
      lng: Number(row.lng),
      distanceM,
      fromPriceMinor: row.from_price_minor === null ? null : Number(row.from_price_minor),
      ratingAvg: row.rating_avg === null ? null : Number(row.rating_avg),
      ratingCount: Number(row.rating_count ?? 0),
      live,
      // What the customer actually asked: "how long until I walk out?"
      timeUntilDoneMin: Math.round(distanceM / WALK_SPEED_M_PER_MIN + live.waitMin),
    }
  })

  return rankNearby(results, sort)
}

/**
 * Closed salons ALWAYS sort to the bottom — the UI renders them in a collapsed
 * "Closed now" group, never interleaved with places you can actually walk into.
 * Exported so the ranking can be tested without a database.
 */
export function rankNearby(salons: NearbySalon[], sort: NearbySort): NearbySalon[] {
  const openRank = (s: NearbySalon) => (s.live.isOpen ? 0 : 1)

  return [...salons].sort((a, b) => {
    const byOpen = openRank(a) - openRank(b)
    if (byOpen !== 0) return byOpen

    if (sort === 'nearest') return a.distanceM - b.distanceM

    if (sort === 'cheapest') {
      // Nulls last: a salon with no published price cannot win "cheapest".
      const priceA = a.fromPriceMinor ?? Number.POSITIVE_INFINITY
      const priceB = b.fromPriceMinor ?? Number.POSITIVE_INFINITY
      if (priceA !== priceB) return priceA - priceB
      return a.distanceM - b.distanceM
    }

    // 'soonest' — the default, and the whole product thesis.
    if (a.timeUntilDoneMin !== b.timeUntilDoneMin) {
      return a.timeUntilDoneMin - b.timeUntilDoneMin
    }
    return a.distanceM - b.distanceM
  })
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
