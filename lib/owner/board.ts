/**
 * The owner's today board — the data behind design-system §5.5.
 *
 * ONE round trip. The board is polled every 10 s by every open owner tab, so it
 * is assembled from a single query with JSON aggregates rather than five
 * selects: staff, hours, today's appointments (with their item snapshots),
 * the active service list for the walk-in sheet, and the owner's last action.
 *
 * ⚠ `now` is an argument here for the same reason it is one in
 * lib/availability/* — the board's arithmetic ("12 min in", "ready at 4:55")
 * has to be reproducible in a test and immune to a wrong device clock. The
 * server's `now` is shipped to the client inside the payload so the client
 * never asks its own clock what time it is.
 */

import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { FREE_HORIZON_MIN } from '@/lib/availability/constants'
import { runLazyHousekeeping } from '@/lib/availability/housekeeping'
import { getLiveStatus } from '@/lib/availability/live'
import { isOccupying } from '@/lib/availability/slots'
import type {
  AppointmentInput,
  HoursInput,
  LiveStatus,
  StaffInput,
} from '@/lib/availability/types'
import type { AppointmentKind, AppointmentStatus, Salon } from '@/lib/db/schema'
import { localDateFor, MINUTE_MS } from '@/lib/utils/time'

/* ═══════════════════════════════════════════════════════════════════════
   Shapes. Every timestamp crosses to the client as an ISO string, because a
   Date does not survive JSON and the board is refetched over HTTP.
   ═══════════════════════════════════════════════════════════════════════ */

export type BoardAppointment = {
  id: string
  serial: number
  staffId: string
  customerName: string
  customerPhone: string | null
  kind: AppointmentKind
  status: AppointmentStatus
  startsAt: string
  endsAt: string
  startedAt: string | null
  completedAt: string | null
  /** Σ of the item duration snapshots — what the shop said it would take. */
  expectedMin: number
  totalMinor: number
  /** Service name snapshots, in order. Never re-read from `services`. */
  services: string[]
}

export type BoardChair = {
  staffId: string
  name: string
  /** 1-based, so the UI can say "Chair 2" without inventing a number. */
  position: number
  /** The person in the chair right now. */
  current: BoardAppointment | null
  /** Who the chair takes next, when nobody is in it. */
  next: BoardAppointment | null
  /** Minutes since this chair last finished someone. null = nothing yet today. */
  idleMin: number | null
  /** Estimated instant this chair is free, ISO. */
  readyAt: string
}

export type BoardService = {
  id: string
  name: string
  priceMinor: number
  durationMin: number
}

export type BoardTotals = {
  done: number
  /** Integer minor units. Formatted at the edge only. */
  moneyMinor: number
}

export type BoardData = {
  salonId: string
  salonName: string
  timezone: string
  isOpenNow: boolean
  acceptsWalkins: boolean
  autoConfirm: boolean
  /** Salon-local calendar date the board is showing. */
  localDate: string
  /** The SERVER's clock, ISO. The board measures elapsed time against this. */
  now: string
  live: LiveStatus
  chairs: BoardChair[]
  /** Confirmed and not yet started, minus whoever is shown on a chair. */
  waiting: BoardAppointment[]
  /** `pending` rows — only ever non-empty when autoConfirm is off. */
  pending: BoardAppointment[]
  totals: BoardTotals
  /** Active services, for the walk-in sheet's chips. */
  services: BoardService[]
}

/* ═══════════════════════════════════════════════════════════════════════
   The query
   ═══════════════════════════════════════════════════════════════════════ */

type ApptJson = {
  id: string
  staffId: string
  status: AppointmentStatus
  kind: AppointmentKind
  serial: number
  customerName: string
  customerPhone: string | null
  startsAt: string
  endsAt: string
  startedAt: string | null
  completedAt: string | null
  expectedMin: number
  totalMinor: number
  services: string[] | null
}

type StaffJson = { id: string; name: string; isActive: boolean }
type HoursJson = { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }
type ServiceJson = { id: string; name: string; priceMinor: number; durationMin: number }

type BoardRow = {
  staff: StaffJson[] | null
  hours: HoursJson[] | null
  appointments: ApptJson[] | null
  services: ServiceJson[] | null
  last_activity_at: string | null
}

/** `to_char` rather than the driver's date handling, so the string is unambiguous UTC. */
function isoUtc(column: string) {
  return sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
}

/**
 * The expected length of a visit: the sum of its item snapshots, falling back
 * to the booked window for a row with no items. Same expression the engine and
 * the housekeeper use, so all three agree on what "should have taken" means.
 */
const EXPECTED_MIN = sql`COALESCE(
  (SELECT SUM(i.duration_min_snapshot)::int
     FROM appointment_items i
    WHERE i.appointment_id = a.id),
  CEIL(EXTRACT(EPOCH FROM (a.ends_at - a.starts_at)) / 60)::int)`

const APPT_JSON = sql`json_build_object(
  'id', a.id::text,
  'staffId', a.staff_id::text,
  'status', a.status::text,
  'kind', a.kind::text,
  'serial', a.serial,
  'customerName', a.customer_name,
  'customerPhone', a.customer_phone,
  'startsAt', ${isoUtc('a.starts_at')},
  'endsAt', ${isoUtc('a.ends_at')},
  'startedAt', ${isoUtc('a.started_at')},
  'completedAt', ${isoUtc('a.completed_at')},
  'expectedMin', ${EXPECTED_MIN},
  'totalMinor', a.total_minor,
  'services', COALESCE(
    (SELECT json_agg(i.name_snapshot ORDER BY i.id)
       FROM appointment_items i
      WHERE i.appointment_id = a.id),
    '[]'::json))`

async function fetchBoardRow(salonId: string, localDate: string): Promise<BoardRow> {
  const result = await db.execute<BoardRow>(sql`
    SELECT
      COALESCE((
        SELECT json_agg(json_build_object(
                 'id', st.id::text, 'name', st.name, 'isActive', st.is_active)
                 ORDER BY st.sort_order, st.created_at)
          FROM staff st
         WHERE st.salon_id = ${salonId}::uuid
      ), '[]'::json) AS staff,

      COALESCE((
        SELECT json_agg(json_build_object(
                 'weekday', sh.weekday,
                 'opensAt', sh.opens_at::text,
                 'closesAt', sh.closes_at::text,
                 'isClosed', sh.is_closed))
          FROM salon_hours sh
         WHERE sh.salon_id = ${salonId}::uuid
      ), '[]'::json) AS hours,

      COALESCE((
        SELECT json_agg(${APPT_JSON} ORDER BY a.starts_at, a.serial)
          FROM appointments a
         WHERE a.salon_id = ${salonId}::uuid
           -- Today's book, plus anything still in a chair from a shift that
           -- ran past midnight. Nothing else can matter to this screen.
           AND (a.local_date = ${localDate}::date OR a.status = 'in_progress')
      ), '[]'::json) AS appointments,

      COALESCE((
        SELECT json_agg(json_build_object(
                 'id', sv.id::text,
                 'name', sv.name,
                 'priceMinor', sv.price_minor,
                 'durationMin', sv.duration_min)
                 ORDER BY sv.sort_order, sv.name)
          FROM services sv
         WHERE sv.salon_id = ${salonId}::uuid AND sv.is_active
      ), '[]'::json) AS services,

      (SELECT ${isoUtc('MAX(GREATEST(a.started_at, a.completed_at))')}
         FROM appointments a
        WHERE a.salon_id = ${salonId}::uuid
          AND (a.started_at IS NOT NULL OR a.completed_at IS NOT NULL)
      ) AS last_activity_at
  `)

  return (
    result.rows[0] ?? {
      staff: [],
      hours: [],
      appointments: [],
      services: [],
      last_activity_at: null,
    }
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Assembly
   ═══════════════════════════════════════════════════════════════════════ */

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(value)
}

function toAppointment(row: ApptJson): BoardAppointment {
  return {
    id: row.id,
    serial: row.serial,
    staffId: row.staffId,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    kind: row.kind,
    status: row.status,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    expectedMin: row.expectedMin,
    totalMinor: row.totalMinor,
    services: row.services ?? [],
  }
}

function toEngineInput(appt: BoardAppointment): AppointmentInput {
  return {
    id: appt.id,
    staffId: appt.staffId,
    status: appt.status,
    kind: appt.kind,
    serial: appt.serial,
    startsAt: new Date(appt.startsAt),
    endsAt: new Date(appt.endsAt),
    startedAt: toDate(appt.startedAt),
    completedAt: toDate(appt.completedAt),
    expectedMin: appt.expectedMin,
  }
}

/**
 * The board's own view of the salon, loaded and assembled.
 *
 * ⚠ Housekeeping runs FIRST, before anything is read (blueprint §6.7). Vercel
 * Hobby runs cron at most once a day, so an `in_progress` row forgotten four
 * hours ago is resolved here, on the read path, or it is never resolved at all.
 * The rules are idempotent single UPDATEs, so paying for them on every poll is
 * cheaper than being wrong.
 */
export async function loadBoard(salon: Salon, now: Date): Promise<BoardData> {
  await runLazyHousekeeping(salon.id, now)

  const localDate = localDateFor(now, salon.timezone)
  const row = await fetchBoardRow(salon.id, localDate)

  const staff: StaffInput[] = (row.staff ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    isActive: s.isActive,
  }))
  const salonHours: HoursInput[] = (row.hours ?? []).map((h) => ({
    weekday: h.weekday,
    opensAt: h.opensAt,
    closesAt: h.closesAt,
    isClosed: h.isClosed,
  }))
  const appointments = (row.appointments ?? []).map(toAppointment)

  const live = getLiveStatus({
    salon: {
      id: salon.id,
      timezone: salon.timezone,
      isOpenNow: salon.isOpenNow,
      slotStepMin: salon.slotStepMin,
      bufferMin: salon.bufferMin,
      minLeadMin: salon.minLeadMin,
    },
    staff,
    salonHours,
    appointments: appointments.map(toEngineInput),
    lastActivityAt: toDate(row.last_activity_at),
    now,
  })

  const nowMs = now.getTime()
  const activeChairs = staff.filter((s) => s.isActive)
  const shown = new Set<string>()
  const chairs: BoardChair[] = activeChairs.map((chair, index) => {
    const mine = appointments.filter((a) => a.staffId === chair.id)

    const current =
      mine
        .filter((a) => a.status === 'in_progress')
        .sort((a, b) => startedMs(b) - startedMs(a))[0] ?? null

    // The next person for an EMPTY chair. A busy chair shows the person in it,
    // never a queue — two things on a card is already one too many.
    const next = current
      ? null
      : (mine
          .filter(
            (a) =>
              a.status === 'confirmed' &&
              a.startedAt === null &&
              new Date(a.endsAt).getTime() > nowMs,
          )
          .sort(
            (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
          )[0] ?? null)

    if (current) shown.add(current.id)
    if (next) shown.add(next.id)

    const lastFinishMs = mine
      .filter((a) => a.completedAt !== null)
      .reduce((latest, a) => Math.max(latest, new Date(a.completedAt as string).getTime()), 0)

    return {
      staffId: chair.id,
      name: chair.name,
      position: index + 1,
      current,
      next,
      idleMin:
        current || lastFinishMs === 0
          ? null
          : Math.max(0, Math.round((nowMs - lastFinishMs) / MINUTE_MS)),
      readyAt: new Date(chairReadyMs(chair.id, appointments, nowMs)).toISOString(),
    }
  })

  const waiting = appointments
    .filter(
      (a) =>
        a.status === 'confirmed' &&
        a.startedAt === null &&
        !shown.has(a.id) &&
        new Date(a.endsAt).getTime() > nowMs,
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())

  const pending = appointments
    .filter((a) => a.status === 'pending')
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())

  const completedToday = appointments.filter((a) => a.status === 'completed')

  return {
    salonId: salon.id,
    salonName: salon.name,
    timezone: salon.timezone,
    isOpenNow: salon.isOpenNow,
    acceptsWalkins: salon.acceptsWalkins,
    autoConfirm: salon.autoConfirm,
    localDate,
    now: now.toISOString(),
    live,
    chairs,
    waiting,
    pending,
    totals: {
      done: completedToday.length,
      moneyMinor: completedToday.reduce((total, a) => total + a.totalMinor, 0),
    },
    services: (row.services ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      priceMinor: s.priceMinor,
      durationMin: s.durationMin,
    })),
  }
}

function startedMs(appt: BoardAppointment): number {
  return new Date(appt.startedAt ?? appt.startsAt).getTime()
}

/**
 * When this chair is free, in the same terms §6.3 uses: an in-progress cut that
 * has overrun finishes NOW, never in the past, and an imminent booking (inside
 * FREE_HORIZON_MIN) already owns the chair.
 */
function chairReadyMs(
  staffId: string,
  appointments: readonly BoardAppointment[],
  nowMs: number,
): number {
  const mine = appointments.filter((a) => a.staffId === staffId && isOccupying(a.status))

  const inProgress = mine
    .filter((a) => a.status === 'in_progress')
    .sort((a, b) => startedMs(b) - startedMs(a))[0]

  if (inProgress) {
    return Math.max(nowMs, startedMs(inProgress) + inProgress.expectedMin * MINUTE_MS)
  }

  const imminent = mine
    .filter(
      (a) =>
        a.status === 'confirmed' &&
        new Date(a.endsAt).getTime() > nowMs &&
        new Date(a.startsAt).getTime() <= nowMs + FREE_HORIZON_MIN * MINUTE_MS,
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0]

  return imminent ? Math.max(nowMs, new Date(imminent.endsAt).getTime()) : nowMs
}

/* ═══════════════════════════════════════════════════════════════════════
   Walk-in placement
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * `planWalkIn` moved to `lib/availability/placement.ts`, which is where the
 * customer's `joinWalkInQueue` and the booking path's chair picker now read it
 * from too. It used to live here and only the owner's sheet used it, which is
 * how it ended up as the only placement path ignoring `blocks`, `staff_hours`
 * and closing time. One implementation, one set of tests, three callers.
 *
 * Re-exported so `@/lib/owner/board` stays a valid import path.
 */
export {
  planWalkIn,
  PLACEMENT_HORIZON_MIN,
} from '@/lib/availability/placement'
export type {
  PlacementAppointment,
  WalkInPlacement,
} from '@/lib/availability/placement'

/* ═══════════════════════════════════════════════════════════════════════
   Day view (/dashboard/calendar)
   ═══════════════════════════════════════════════════════════════════════ */

export type DayColumn = {
  staffId: string
  name: string
  position: number
  appointments: BoardAppointment[]
}

export type DayData = {
  salonId: string
  timezone: string
  localDate: string
  /** `YYYY-MM-DD` of the salon's today, so the UI can show the Today chip. */
  todayLocalDate: string
  now: string
  columns: DayColumn[]
  total: number
}

export async function loadDay(salon: Salon, localDate: string, now: Date): Promise<DayData> {
  const result = await db.execute<{ staff: StaffJson[] | null; appointments: ApptJson[] | null }>(sql`
    SELECT
      COALESCE((
        SELECT json_agg(json_build_object(
                 'id', st.id::text, 'name', st.name, 'isActive', st.is_active)
                 ORDER BY st.sort_order, st.created_at)
          FROM staff st
         WHERE st.salon_id = ${salon.id}::uuid
      ), '[]'::json) AS staff,
      COALESCE((
        SELECT json_agg(${APPT_JSON} ORDER BY a.starts_at, a.serial)
          FROM appointments a
         WHERE a.salon_id = ${salon.id}::uuid
           AND a.local_date = ${localDate}::date
      ), '[]'::json) AS appointments
  `)

  const row = result.rows[0] ?? { staff: [], appointments: [] }
  const appointments = (row.appointments ?? []).map(toAppointment)

  // Inactive chairs still appear when they have work on this day — history has
  // to stay readable after a chair is removed (blueprint §11.3).
  const columns: DayColumn[] = (row.staff ?? [])
    .filter((s) => s.isActive || appointments.some((a) => a.staffId === s.id))
    .map((s, index) => ({
      staffId: s.id,
      name: s.name,
      position: index + 1,
      appointments: appointments.filter((a) => a.staffId === s.id),
    }))

  return {
    salonId: salon.id,
    timezone: salon.timezone,
    localDate,
    todayLocalDate: localDateFor(now, salon.timezone),
    now: now.toISOString(),
    columns,
    total: appointments.length,
  }
}
