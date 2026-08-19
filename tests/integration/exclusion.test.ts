import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { isExclusionViolation, PG_EXCLUSION_VIOLATION } from '@/lib/utils/errors'
import { appointments, salons, staff, user } from '@/lib/db/schema'

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * The constraint that makes this app correct — against a REAL database.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * An application-level "is this slot free?" check is a race condition with
 * extra steps: two requests can both read *free* before either writes. The
 * partial EXCLUDE constraint is the only thing that actually prevents
 * double-booking, so it gets tested against real Postgres (PGlite = PG 18 in
 * WASM) rather than mocked.
 *
 * `lib/db/index.ts` opens its connection at import time, so DATABASE_URL is
 * pointed at memory BEFORE that import happens — otherwise this test would
 * fight a running `npm run dev` for the on-disk lock file.
 */
process.env.DATABASE_URL = 'memory://nextchair-test'
const { createMemoryDb } = await import('@/lib/db')

type Handles = ReturnType<typeof createMemoryDb>

let client: Handles['client']
let db: Handles['db']
let salonId: string
let chairA: string
let chairB: string

const ROOT = process.cwd()
const LOCAL_DATE = '2026-08-17'

/** 10:00 Dhaka on LOCAL_DATE, +n minutes. */
function at(minutesPastTen: number): Date {
  return new Date(Date.parse(`${LOCAL_DATE}T04:00:00Z`) + minutesPastTen * 60_000)
}

let serial = 0

async function insertAppointment(over: {
  staffId: string
  startsAt: Date
  endsAt: Date
  status?: (typeof appointments.$inferInsert)['status']
  kind?: (typeof appointments.$inferInsert)['kind']
}) {
  serial += 1
  const [row] = await db
    .insert(appointments)
    .values({
      salonId,
      staffId: over.staffId,
      customerName: `Customer ${serial}`,
      kind: over.kind ?? 'booking',
      status: over.status ?? 'confirmed',
      startsAt: over.startsAt,
      endsAt: over.endsAt,
      localDate: LOCAL_DATE,
      serial,
      totalMinor: 45000,
    })
    .returning({ id: appointments.id, status: appointments.status })
  return row
}

/** The Postgres SQLSTATE, wherever the driver decided to hang it. */
function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const direct = (error as { code?: unknown }).code
  if (typeof direct === 'string') return direct
  const cause = (error as { cause?: unknown }).cause
  return cause && cause !== error ? pgCode(cause) : undefined
}

async function expectOverlapRejected(insert: () => Promise<unknown>) {
  let thrown: unknown
  try {
    await insert()
  } catch (error) {
    thrown = error
  }
  expect(thrown, 'the second overlapping row must be rejected by the database').toBeDefined()
  // 23P01 is EXPECTED TRAFFIC on the booking path, not a crash: two people
  // reached for the same chair and the database picked one.
  expect(isExclusionViolation(thrown)).toBe(true)
  expect(pgCode(thrown), 'the SQLSTATE the booking action branches on').toBe(
    PG_EXCLUSION_VIOLATION,
  )
  return thrown
}

beforeAll(async () => {
  const handles = createMemoryDb()
  client = handles.client
  db = handles.db

  // Same three steps as lib/db/migrate.ts, in the same order: extensions
  // (btree_gist is what lets EXCLUDE mix `=` with `&&`), the generated table
  // DDL, then the constraints drizzle-kit cannot generate.
  const sqlDir = join(ROOT, 'lib', 'db', 'sql')
  const migrationsDir = join(ROOT, 'lib', 'db', 'migrations')

  await client.exec(await readFile(join(sqlDir, '000_extensions.sql'), 'utf8'))

  const generated = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort()
  expect(generated.length).toBeGreaterThan(0)
  for (const file of generated) {
    await client.exec(await readFile(join(migrationsDir, file), 'utf8'))
  }

  await client.exec(await readFile(join(sqlDir, '999_constraints.sql'), 'utf8'))

  const constraint = await client.query<{ conname: string }>(
    `SELECT conname FROM pg_constraint WHERE conname = 'appointments_no_overlap'`,
  )
  expect(
    constraint.rows.length,
    'without appointments_no_overlap nothing prevents double-booking',
  ).toBe(1)

  await db.insert(user).values({
    id: 'owner-1',
    name: 'Demo Owner',
    email: 'owner@demo.test',
    role: 'owner',
  })

  const [salon] = await db
    .insert(salons)
    .values({
      ownerId: 'owner-1',
      name: 'Demo Cuts',
      slug: 'demo-cuts',
      status: 'active',
      isOpenNow: true,
      lat: 23.8103,
      lng: 90.4125,
    })
    .returning({ id: salons.id })
  salonId = salon.id

  const chairs = await db
    .insert(staff)
    .values([
      { salonId, name: 'Chair A' },
      { salonId, name: 'Chair B' },
    ])
    .returning({ id: staff.id, name: staff.name })
  chairA = chairs[0].id
  chairB = chairs[1].id
})

afterAll(async () => {
  await client?.close()
})

describe('appointments_no_overlap', () => {
  it('rejects two overlapping occupying appointments on the same chair', async () => {
    await insertAppointment({ staffId: chairA, startsAt: at(0), endsAt: at(45) })

    await expectOverlapRejected(() =>
      insertAppointment({ staffId: chairA, startsAt: at(30), endsAt: at(75) }),
    )
  })

  it('rejects the overlap for every pair of occupying statuses', async () => {
    const occupying = ['pending', 'confirmed', 'in_progress'] as const
    for (const first of occupying) {
      for (const second of occupying) {
        await insertAppointment({
          staffId: chairA,
          startsAt: at(600),
          endsAt: at(630),
          status: first,
        })
        await expectOverlapRejected(() =>
          insertAppointment({
            staffId: chairA,
            startsAt: at(615),
            endsAt: at(645),
            status: second,
          }),
        )
        await client.exec(`DELETE FROM appointments WHERE staff_id = '${chairA}'::uuid`)
      }
    }
  })

  it('lets a cancelled appointment free its slot for someone else', async () => {
    // This is what the partial WHERE clause buys: a cancellation is not a
    // tombstone that blocks the chair forever.
    await insertAppointment({
      staffId: chairB,
      startsAt: at(120),
      endsAt: at(165),
      status: 'cancelled_by_customer',
    })

    const replacement = await insertAppointment({
      staffId: chairB,
      startsAt: at(120),
      endsAt: at(165),
    })
    expect(replacement.status).toBe('confirmed')
  })

  it('frees the slot for every non-occupying status', async () => {
    const freed = ['cancelled_by_customer', 'cancelled_by_salon', 'no_show', 'completed'] as const
    for (const status of freed) {
      await insertAppointment({
        staffId: chairB,
        startsAt: at(300),
        endsAt: at(345),
        status,
      })
      const replacement = await insertAppointment({
        staffId: chairB,
        startsAt: at(300),
        endsAt: at(345),
      })
      expect(replacement.id, `status ${status} must free the chair`).toBeDefined()
      await client.exec(`DELETE FROM appointments WHERE staff_id = '${chairB}'::uuid`)
    }
  })

  it('allows the same time on a different chair — the constraint is per staff', async () => {
    const a = await insertAppointment({ staffId: chairA, startsAt: at(240), endsAt: at(285) })
    const b = await insertAppointment({ staffId: chairB, startsAt: at(240), endsAt: at(285) })
    expect(a.id).toBeDefined()
    expect(b.id).toBeDefined()
    expect(a.id).not.toBe(b.id)
  })

  it('allows back-to-back appointments — ranges are half-open, touching is not overlapping', async () => {
    await insertAppointment({ staffId: chairA, startsAt: at(400), endsAt: at(445) })
    const next = await insertAppointment({ staffId: chairA, startsAt: at(445), endsAt: at(490) })
    expect(next.id).toBeDefined()
  })

  it('protects a walk-in from being overlapped by an online booking', async () => {
    /*
     * THE decision most competitors get wrong: they keep the walk-in queue in a
     * separate structure, so an online booking can land on top of the man
     * already sitting in the chair. Here a walk-in IS an appointment, so the
     * same constraint defends it — and it defends in both directions.
     */
    await insertAppointment({
      staffId: chairA,
      startsAt: at(800),
      endsAt: at(830),
      kind: 'walkin',
      status: 'confirmed',
    })

    await expectOverlapRejected(() =>
      insertAppointment({
        staffId: chairA,
        startsAt: at(815),
        endsAt: at(860),
        kind: 'booking',
        status: 'pending',
      }),
    )

    // …and the other way round: a walk-in cannot be shoved onto a booked chair.
    await insertAppointment({
      staffId: chairB,
      startsAt: at(800),
      endsAt: at(830),
      kind: 'booking',
    })
    await expectOverlapRejected(() =>
      insertAppointment({
        staffId: chairB,
        startsAt: at(810),
        endsAt: at(840),
        kind: 'walkin',
      }),
    )
  })

  it('also rejects the overlap when a booking is UPDATEd onto a taken chair', async () => {
    await insertAppointment({ staffId: chairA, startsAt: at(1000), endsAt: at(1045) })
    const mover = await insertAppointment({
      staffId: chairB,
      startsAt: at(1000),
      endsAt: at(1045),
    })

    await expectOverlapRejected(() =>
      db.execute(
        `UPDATE appointments SET staff_id = '${chairA}'::uuid WHERE id = '${mover.id}'::uuid`,
      ),
    )
  })
})
