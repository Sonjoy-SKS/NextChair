import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * The product's core promise, tested end to end against a real database.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * "The owner taps Done and the customer's wait number drops."
 *
 * Everything else in this codebase is in service of that sentence, so it gets
 * an assertion rather than a claim. This drives the REAL read path the owner
 * board and the customer's live badge both use — `loadBoard` → `getLiveStatus`
 * — against real Postgres, and checks the numbers actually move.
 *
 * WHAT THIS COVERS: DB state → engine → the numbers a customer sees, across a
 * start and a completion, plus the lazy housekeeping rules firing on read.
 *
 * WHAT THIS DOES NOT COVER: the Server Action authorisation layer, which needs
 * a request context (`headers()`) that does not exist in a node test. That is
 * covered by `requireSalonOwner` being on every action and by an out-of-band
 * check that another owner's salonId returns 403.
 *
 * As in exclusion.test.ts, DATABASE_URL is pointed at memory BEFORE lib/db is
 * imported — here we deliberately migrate the GLOBAL handle, because the code
 * under test (`loadBoard`) imports that handle rather than taking one.
 */
process.env.DATABASE_URL = 'memory://nextchair-live-loop'

const { db, client } = await import('@/lib/db')
const { appointments, appointmentItems, salonHours, salons, services, staff, user } =
  await import('@/lib/db/schema')
const { loadBoard } = await import('@/lib/owner/board')
const { assertTransition } = await import('@/lib/actions/status')
const { STALE_ACTIVITY_MIN, STALE_IN_PROGRESS_MIN } = await import('@/lib/availability/constants')

const ROOT = process.cwd()
const LOCAL_DATE = '2026-08-17'

/** 14:00 Asia/Dhaka on LOCAL_DATE — comfortably inside 09:00–21:00 opening hours. */
const NOW = new Date('2026-08-17T08:00:00Z')
const minutes = (n: number) => n * 60_000

let salonId: string
let chairA: string
let chairB: string
let serviceId: string

async function addAppointment(row: {
  staffId: string
  serial: number
  status: 'confirmed' | 'in_progress' | 'completed'
  startsAt: Date
  endsAt: Date
  startedAt?: Date | null
  kind?: 'booking' | 'walkin'
}) {
  const [appt] = await db
    .insert(appointments)
    .values({
      salonId,
      staffId: row.staffId,
      customerName: `Customer ${row.serial}`,
      kind: row.kind ?? 'booking',
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      startedAt: row.startedAt ?? null,
      localDate: LOCAL_DATE,
      serial: row.serial,
      totalMinor: 25000,
    })
    .returning({ id: appointments.id })

  // The duration snapshot is what the engine treats as "what the shop said it
  // would take", so it has to exist for the wait maths to mean anything.
  await db.insert(appointmentItems).values({
    appointmentId: appt.id,
    serviceId,
    nameSnapshot: 'Haircut',
    priceMinorSnapshot: 25000,
    durationMinSnapshot: 30,
  })

  return appt.id
}

beforeAll(async () => {
  const sqlDir = join(ROOT, 'lib', 'db', 'sql')
  const migrationsDir = join(ROOT, 'lib', 'db', 'migrations')

  await client.exec(await readFile(join(sqlDir, '000_extensions.sql'), 'utf8'))
  const generated = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort()
  for (const file of generated) {
    await client.exec(await readFile(join(migrationsDir, file), 'utf8'))
  }
  await client.exec(await readFile(join(sqlDir, '999_constraints.sql'), 'utf8'))

  await db.insert(user).values({
    id: 'owner-live',
    name: 'Demo Owner',
    email: 'owner-live@demo.test',
    role: 'owner',
  })

  const [salon] = await db
    .insert(salons)
    .values({
      ownerId: 'owner-live',
      name: 'Loop Cuts',
      slug: 'loop-cuts',
      status: 'active',
      isOpenNow: true,
      timezone: 'Asia/Dhaka',
      lat: 23.8103,
      lng: 90.4125,
      slotStepMin: 15,
      bufferMin: 0,
      minLeadMin: 30,
    })
    .returning({ id: salons.id })
  salonId = salon.id

  // Open every day 09:00–21:00 so the test never depends on which weekday it is.
  await db.insert(salonHours).values(
    Array.from({ length: 7 }, (_, weekday) => ({
      salonId,
      weekday,
      opensAt: '09:00',
      closesAt: '21:00',
      isClosed: false,
    })),
  )

  const [service] = await db
    .insert(services)
    .values({ salonId, name: 'Haircut', priceMinor: 25000, durationMin: 30 })
    .returning({ id: services.id })
  serviceId = service.id

  const [a, b] = await db
    .insert(staff)
    .values([
      { salonId, name: 'Rakib', sortOrder: 1 },
      { salonId, name: 'Sohel', sortOrder: 2 },
    ])
    .returning({ id: staff.id })
  chairA = a.id
  chairB = b.id
})

afterAll(async () => {
  await client.close()
})

async function currentSalon() {
  const [row] = await db.select().from(salons).where(eq(salons.id, salonId)).limit(1)
  return row
}

describe('the live loop: owner taps Done, the customer number drops', () => {
  let inProgressId: string

  it('sets up a busy shop: both chairs occupied, so there is a real wait', async () => {
    // Chair A is mid-cut: started 10 min ago, 30 min job → free in 20 min.
    inProgressId = await addAppointment({
      staffId: chairA,
      serial: 1,
      status: 'in_progress',
      startsAt: new Date(NOW.getTime() - minutes(10)),
      endsAt: new Date(NOW.getTime() + minutes(20)),
      startedAt: new Date(NOW.getTime() - minutes(10)),
    })

    // Chair B has someone due in 10 min — inside FREE_HORIZON_MIN, so that
    // chair does NOT count as free; walking in now would not get you served.
    await addAppointment({
      staffId: chairB,
      serial: 2,
      status: 'confirmed',
      startsAt: new Date(NOW.getTime() + minutes(10)),
      endsAt: new Date(NOW.getTime() + minutes(40)),
    })

    const board = await loadBoard(await currentSalon(), NOW)

    expect(board.live.isOpen).toBe(true)
    expect(board.live.totalChairs).toBe(2)
    expect(board.live.freeChairs, 'both chairs are spoken for').toBe(0)
    expect(board.live.waitMin, 'the nearest chair frees in 20 min').toBe(20)
    expect(board.live.nowServingSerial, 'serial 1 is in the chair').toBe(1)
  })

  it('drops the wait to zero the moment the owner completes the cut', async () => {
    const before = await loadBoard(await currentSalon(), NOW)

    // Exactly what `completeService` writes, through the same guard every
    // status write in the app goes through.
    assertTransition('in_progress', 'completed', 'salon')
    await db
      .update(appointments)
      .set({ status: 'completed', completedAt: NOW })
      .where(eq(appointments.id, inProgressId))

    const after = await loadBoard(await currentSalon(), NOW)

    expect(after.live.freeChairs, 'the finished chair is now free').toBe(1)
    expect(after.live.waitMin, 'a free chair means no wait').toBe(0)
    expect(after.live.waitMin).toBeLessThan(before.live.waitMin)
    expect(after.live.nowServingSerial, 'nobody is in the chair now').toBeNull()
    expect(after.totals.done, 'the day total counts the finished cut').toBe(1)
  })

  it('goes stale rather than lying when the owner stops touching the app', async () => {
    // A row abandoned mid-cut, older than the housekeeping threshold.
    const abandoned = new Date(NOW.getTime() - minutes(STALE_IN_PROGRESS_MIN + 60))
    await addAppointment({
      staffId: chairA,
      serial: 3,
      status: 'in_progress',
      startsAt: abandoned,
      endsAt: new Date(abandoned.getTime() + minutes(30)),
      startedAt: abandoned,
    })

    // Push the earlier visit wholly into the past — BOTH timestamps, since
    // `lastActivityAt` is the latest of startedAt/completedAt. Otherwise the
    // Start and Done from the previous test are themselves recent owner
    // activity, and the board would be right to call itself 'live'.
    const longAgo = new Date(NOW.getTime() - minutes(STALE_ACTIVITY_MIN + 120))
    await db
      .update(appointments)
      .set({ startedAt: longAgo, completedAt: longAgo })
      .where(eq(appointments.serial, 1))

    const board = await loadBoard(await currentSalon(), NOW)

    // Lying about a wait time once loses the customer forever, so the board
    // admits it does not know instead of showing a confident number.
    expect(board.live.confidence).toBe('stale')
  })

  it('auto-completes a forgotten in_progress row on read, not on a cron', async () => {
    // Vercel Hobby runs cron once a day, so this rule has to fire lazily on
    // read or an abandoned row would hang around for hours.
    const [row] = await db
      .select({ status: appointments.status, completedAt: appointments.completedAt })
      .from(appointments)
      .where(eq(appointments.serial, 3))
      .limit(1)

    expect(row.status, 'the 4-hour-old row was swept up by housekeeping').toBe('completed')
    // Completed at start + expected duration, NOT at `now` — otherwise an
    // abandoned row would poison the duration actuals a future estimator learns from.
    expect(row.completedAt).not.toBeNull()
    expect(row.completedAt!.getTime()).toBeLessThan(NOW.getTime())
  })
})
