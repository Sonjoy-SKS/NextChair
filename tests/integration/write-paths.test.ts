import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { and, eq } from 'drizzle-orm'

/*
 * ═══════════════════════════════════════════════════════════════════════════
 * The WRITE paths, against a real database.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `getSlots` — the read path — has always honoured `blocks` and `staff_hours`,
 * and it has tests. The three write paths honoured neither, and had none. That
 * is not a coincidence: an untested surface is where the bugs go to live.
 *
 * These drive the actual Server Actions (`createBooking`, `joinWalkInQueue`,
 * `cancelByCustomer`, `addWalkIn`) end to end against PGlite — the same
 * PostgreSQL 18 the app runs on, with the same EXCLUDE constraint — so the
 * assertions are about what actually lands in the table.
 *
 * Two things are stubbed, and only two:
 *  • `@/lib/auth/guards`, which needs a request context (`headers()`) that does
 *    not exist in a node test. The guards themselves are covered by their own
 *    presence on every action; what is under test here is what happens AFTER
 *    authorisation succeeds.
 *  • `next/cache`, which is a no-op outside a request.
 *
 * As in the other integration tests, DATABASE_URL is pointed at memory BEFORE
 * `lib/db` is imported, because the actions import that handle rather than
 * taking one.
 */

process.env.DATABASE_URL = 'memory://nextchair-write-paths'

type SessionUser = { id: string; role: 'customer' | 'owner' | 'admin' }

const stub = vi.hoisted(() => ({
  user: { id: 'customer-1', role: 'customer' } as SessionUser,
  loadSalon: null as null | ((salonId: string) => Promise<unknown>),
}))

vi.mock('next/cache', () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}))

vi.mock('@/lib/auth/guards', () => ({
  getSessionUser: async () => stub.user,
  requireUser: async () => stub.user,
  requireUserAction: async () => stub.user,
  requireAdmin: async () => stub.user,
  requireRole: async () => stub.user,
  requireSalonOwner: async (salonId: string) => {
    if (!stub.loadSalon) throw new Error('test harness: no salon loader')
    return stub.loadSalon(salonId)
  },
}))

const { db, client } = await import('@/lib/db')
const {
  appointments,
  appointmentItems,
  blocks,
  notifications,
  salonHours,
  salons,
  services,
  staff,
  staffHours,
  user,
} = await import('@/lib/db/schema')
const { createBooking, joinWalkInQueue, cancelByCustomer } = await import(
  '@/lib/actions/booking'
)
const { addWalkIn, acceptBooking, startService } = await import('@/lib/actions/queue')
const { instantFromLocal, timeToMinutes, weekdayOfLocalDate } = await import(
  '@/lib/utils/time'
)
const { findNearbySalons } = await import('@/lib/availability/nearby')
const { STALE_IN_PROGRESS_MIN } = await import('@/lib/availability/constants')

const ROOT = process.cwd()
const TZ = 'Asia/Dhaka'
const LOCAL_DATE = '2026-08-17'
const WEEKDAY = weekdayOfLocalDate(LOCAL_DATE)
const MIN = 60_000

/** A salon-local wall clock time on LOCAL_DATE, as a real instant. */
function at(hhmm: string, localDate = LOCAL_DATE): Date {
  return instantFromLocal(localDate, timeToMinutes(hhmm), TZ)
}

/** 12:00 Dhaka — comfortably inside every fixture's opening hours. */
const NOW = at('12:00')

type Fixture = {
  salonId: string
  chairs: string[]
  serviceId: string
  /** A 90-minute service, for the "does not fit before closing" cases. */
  longServiceId: string
}

let fixtureCount = 0

/**
 * A whole salon, self-contained. Every test gets its own so that one test's
 * appointments can never explain another test's result.
 */
async function makeSalon(over: {
  chairs?: number
  opensAt?: string
  closesAt?: string
  autoConfirm?: boolean
  acceptsWalkins?: boolean
  bufferMin?: number
  minLeadMin?: number
} = {}): Promise<Fixture> {
  fixtureCount += 1
  const ownerId = `owner-${fixtureCount}`

  await db.insert(user).values({
    id: ownerId,
    name: `Owner ${fixtureCount}`,
    email: `owner-${fixtureCount}@demo.test`,
    role: 'owner',
  })

  const [salon] = await db
    .insert(salons)
    .values({
      ownerId,
      name: `Shop ${fixtureCount}`,
      slug: `shop-${fixtureCount}`,
      status: 'active',
      isOpenNow: true,
      acceptsWalkins: over.acceptsWalkins ?? true,
      autoConfirm: over.autoConfirm ?? true,
      timezone: TZ,
      lat: 23.8103,
      lng: 90.4125,
      slotStepMin: 15,
      bufferMin: over.bufferMin ?? 0,
      minLeadMin: over.minLeadMin ?? 30,
    })
    .returning({ id: salons.id })

  await db.insert(salonHours).values(
    Array.from({ length: 7 }, (_, weekday) => ({
      salonId: salon.id,
      weekday,
      opensAt: over.opensAt ?? '09:00',
      closesAt: over.closesAt ?? '21:00',
      isClosed: false,
    })),
  )

  const serviceRows = await db
    .insert(services)
    .values([
      { salonId: salon.id, name: 'Haircut', priceMinor: 25000, durationMin: 30, sortOrder: 1 },
      { salonId: salon.id, name: 'Full works', priceMinor: 90000, durationMin: 90, sortOrder: 2 },
    ])
    .returning({ id: services.id })

  const chairRows = await db
    .insert(staff)
    .values(
      Array.from({ length: over.chairs ?? 1 }, (_, i) => ({
        salonId: salon.id,
        name: `Chair ${i + 1}`,
        sortOrder: i + 1,
      })),
    )
    .returning({ id: staff.id })

  return {
    salonId: salon.id,
    chairs: chairRows.map((c) => c.id),
    serviceId: serviceRows[0].id,
    longServiceId: serviceRows[1].id,
  }
}

let customerCount = 0

/**
 * A fresh customer for each booking test.
 *
 * `createBooking` rate-limits per user on a `created_at` count, and every test
 * in this file runs inside the same frozen minute — so reusing one customer
 * would make the sixth test in the file fail for a reason that has nothing to do
 * with what it is testing.
 */
async function asNewCustomer(name = 'Rana'): Promise<string> {
  customerCount += 1
  const id = `cust-${customerCount}`
  await db.insert(user).values({
    id,
    name,
    email: `${id}@demo.test`,
    role: 'customer',
    phone: '017',
  })
  stub.user = { id, role: 'customer' }
  return id
}

async function apptById(id: string) {
  const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1)
  return row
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

  await db.insert(user).values([
    { id: 'customer-1', name: 'Rana', email: 'rana@demo.test', role: 'customer', phone: '017' },
    { id: 'customer-2', name: 'Tariq', email: 'tariq@demo.test', role: 'customer' },
  ])

  stub.loadSalon = async (salonId: string) => {
    const [row] = await db.select().from(salons).where(eq(salons.id, salonId)).limit(1)
    if (!row) throw new Error('test harness: salon not found')
    return row
  }

  // Only `Date` is faked. Faking the timer queue as well would stall PGlite,
  // which is real WASM Postgres doing real asynchronous work.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterAll(async () => {
  vi.useRealTimers()
  await client.close()
})

/* ═══════════════════════════════════════════════════════════════════════
   A2/A3 — the booking path honours blocks and staff hours
   ═══════════════════════════════════════════════════════════════════════ */

describe('createBooking — blocks', () => {
  it('refuses a slot the owner has blocked out, and takes the one after it', async () => {
    /*
     * ⚠ `blocks` are NOT in `appointments_no_overlap` — the database will insert
     * this row without complaint. If the action does not check, the customer is
     * simply booked into the owner's lunch break and nobody finds out until
     * 13:30.
     */
    const shop = await makeSalon()
    await asNewCustomer()
    await db.insert(blocks).values({
      salonId: shop.salonId,
      staffId: null, // the whole salon: lunch, prayer, a power cut
      startsAt: at('13:00'),
      endsAt: at('14:00'),
    })

    const blocked = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('13:15').toISOString(),
    })
    expect(blocked.ok, 'a booking inside the block must be refused').toBe(false)
    expect(blocked.ok === false && blocked.code).toBe('SLOT_TAKEN')

    // Nothing was written — not even a row that would later have to be cleaned up.
    const rows = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.salonId, shop.salonId))
    expect(rows).toHaveLength(0)

    const after = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('14:00').toISOString(),
    })
    expect(after.ok, 'the slot after the block is still bookable').toBe(true)
  })

  it('sends the booking to a chair the block does not cover', async () => {
    const shop = await makeSalon({ chairs: 2 })
    await asNewCustomer()
    await db.insert(blocks).values({
      salonId: shop.salonId,
      staffId: shop.chairs[0],
      startsAt: at('15:00'),
      endsAt: at('16:00'),
    })

    const result = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('15:00').toISOString(),
    })
    expect(result.ok).toBe(true)

    const row = await apptById(result.ok === true ? result.appointmentId : '')
    expect(row.staffId, 'the blocked chair must not have taken it').toBe(shop.chairs[1])
  })
})

describe('createBooking — staff hours', () => {
  it('will not hand a 20:00 booking to a barber whose shift ends at 14:00', async () => {
    const shop = await makeSalon()
    await asNewCustomer()
    await db.insert(staffHours).values({
      staffId: shop.chairs[0],
      weekday: WEEKDAY,
      startsAt: '10:00',
      endsAt: '14:00',
    })

    const late = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('20:00').toISOString(),
    })
    expect(late.ok).toBe(false)
    expect(late.ok === false && late.code).toBe('SLOT_TAKEN')

    const onShift = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('13:00').toISOString(),
    })
    expect(onShift.ok, 'the same chair takes a booking inside its shift').toBe(true)
  })

  it('refuses a visit that starts on shift but would end after it', async () => {
    // Half a haircut is not a service.
    const shop = await makeSalon()
    await asNewCustomer()
    await db.insert(staffHours).values({
      staffId: shop.chairs[0],
      weekday: WEEKDAY,
      startsAt: '10:00',
      endsAt: '14:00',
    })

    const overrun = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('13:45').toISOString(),
    })
    expect(overrun.ok).toBe(false)
    expect(overrun.ok === false && overrun.code).toBe('SLOT_TAKEN')
  })

  it('picks the chair that is still on shift when another has gone home', async () => {
    const shop = await makeSalon({ chairs: 2 })
    await asNewCustomer()
    await db.insert(staffHours).values({
      staffId: shop.chairs[0],
      weekday: WEEKDAY,
      startsAt: '09:00',
      endsAt: '14:00',
    })

    const result = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('18:00').toISOString(),
    })
    expect(result.ok).toBe(true)

    const row = await apptById(result.ok === true ? result.appointmentId : '')
    expect(row.staffId).toBe(shop.chairs[1])
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   A2/A3/A4 — the customer's walk-in queue
   ═══════════════════════════════════════════════════════════════════════ */

describe('joinWalkInQueue', () => {
  it('starts the walk-in after a block rather than inside it', async () => {
    const shop = await makeSalon()
    await asNewCustomer()
    await db.insert(blocks).values({
      salonId: shop.salonId,
      staffId: null,
      startsAt: at('11:30'),
      endsAt: at('12:45'),
    })

    const result = await joinWalkInQueue({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(true)
    expect(result.ok === true && result.startsAt).toBe(at('12:45').toISOString())
  })

  it('refuses when nothing fits before closing time', async () => {
    // 12:00 now, shop shuts at 13:00, a 90-minute service.
    const shop = await makeSalon({ closesAt: '13:00' })
    await asNewCustomer()
    const result = await joinWalkInQueue({
      salonId: shop.salonId,
      serviceIds: [shop.longServiceId],
    })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('SLOT_TAKEN')
  })

  it('waits for an overrunning cut whose booked window has already passed', async () => {
    /*
     * A cut booked 11:00–11:30 that was actually started at 11:55 has an
     * `ends_at` in the PAST and scissors still in it. Loading only rows with
     * `ends_at > now` would hide it and seat the walk-in on top of the man in
     * the chair — the exclusion constraint would not object, because the ranges
     * genuinely do not overlap.
     */
    const shop = await makeSalon()
    await asNewCustomer()
    await db.insert(appointments).values({
      salonId: shop.salonId,
      staffId: shop.chairs[0],
      customerName: 'Mid-cut',
      kind: 'booking',
      status: 'in_progress',
      startsAt: at('11:00'),
      endsAt: at('11:30'),
      startedAt: at('11:55'),
      localDate: LOCAL_DATE,
      serial: 800,
      totalMinor: 25000,
    })
    await db.insert(appointmentItems).values({
      appointmentId: (
        await db
          .select({ id: appointments.id })
          .from(appointments)
          .where(
            and(eq(appointments.salonId, shop.salonId), eq(appointments.serial, 800)),
          )
          .limit(1)
      )[0].id,
      serviceId: shop.serviceId,
      nameSnapshot: 'Haircut',
      priceMinorSnapshot: 25000,
      durationMinSnapshot: 30,
    })

    const result = await joinWalkInQueue({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(true)
    // Started 11:55 + 30 minutes of work = 12:25, not "now".
    expect(result.ok === true && result.startsAt).toBe(at('12:25').toISOString())
  })

  it('skips a chair that is off shift', async () => {
    const shop = await makeSalon({ chairs: 2 })
    await asNewCustomer()
    await db.insert(staffHours).values({
      staffId: shop.chairs[0],
      weekday: WEEKDAY,
      startsAt: '09:00',
      endsAt: '11:00',
    })

    const result = await joinWalkInQueue({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(true)
    const row = await apptById(result.ok === true ? result.appointmentId : '')
    expect(row.staffId).toBe(shop.chairs[1])
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   A4 — the owner's walk-in sheet respects closing time
   ═══════════════════════════════════════════════════════════════════════ */

describe('addWalkIn — closing time', () => {
  it('refuses a walk-in that cannot finish before the shutter comes down', async () => {
    /*
     * This action used to use a flat 12-hour horizon and never load
     * `salon_hours` at all, so it happily issued a serial number for 13:30 at a
     * shop that shuts at 13:00.
     */
    const shop = await makeSalon({ closesAt: '13:00' })
    stub.user = { id: 'owner-x', role: 'owner' }

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.longServiceId],
    })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('CONFLICT')

    const rows = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.salonId, shop.salonId))
    expect(rows, 'no serial number for a chair that will not exist').toHaveLength(0)
  })

  it('takes the walk-in that just fits, and ends it on the closing bell', async () => {
    const shop = await makeSalon({ closesAt: '13:00' })
    stub.user = { id: 'owner-x', role: 'owner' }

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(true)

    const row = await apptById(result.ok === true ? result.appointmentId : '')
    expect(row.startsAt.getTime()).toBe(NOW.getTime())
    expect(row.endsAt.getTime()).toBeLessThanOrEqual(at('13:00').getTime())
  })

  it('refuses a walk-in when the shop is shut', async () => {
    const shop = await makeSalon({ opensAt: '18:00', closesAt: '20:00' })
    stub.user = { id: 'owner-x', role: 'owner' }

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('CLOSED')
  })

  it('places the walk-in after a block instead of inside it', async () => {
    const shop = await makeSalon()
    stub.user = { id: 'owner-x', role: 'owner' }
    await db.insert(blocks).values({
      salonId: shop.salonId,
      staffId: null,
      startsAt: at('12:00'),
      endsAt: at('12:30'),
    })

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(true)

    const row = await apptById(result.ok === true ? result.appointmentId : '')
    expect(row.startsAt.getTime()).toBe(at('12:30').getTime())
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   A8 — the walk-in rate limit counts walk-ins
   ═══════════════════════════════════════════════════════════════════════ */

describe('addWalkIn — rate limit scope', () => {
  async function fillRecent(
    salonId: string,
    chairId: string,
    count: number,
    kind: 'booking' | 'walkin',
  ) {
    // `completed` rows so the EXCLUDE constraint stays out of the way — the rate
    // limit counts `created_at`, and does not care about status.
    await db.insert(appointments).values(
      Array.from({ length: count }, (_, i) => ({
        salonId,
        staffId: chairId,
        customerId: kind === 'booking' ? 'customer-2' : null,
        customerName: `Recent ${i}`,
        kind,
        status: 'completed' as const,
        startsAt: new Date(NOW.getTime() - (i + 2) * 60 * MIN),
        endsAt: new Date(NOW.getTime() - (i + 1) * 60 * MIN),
        localDate: LOCAL_DATE,
        serial: 900 + i,
        totalMinor: 25000,
        createdAt: new Date(NOW.getTime() - 10_000),
        updatedAt: NOW,
      })),
    )
  }

  it('lets the owner keep working through a burst of online bookings', async () => {
    /*
     * THE BUG: the limit counted every appointment for the salon in the last
     * minute. Twenty online bookings on a busy Friday evening locked the owner
     * out of their own walk-in sheet, with a RATE_LIMITED they could do nothing
     * about — the busiest moment of the week is exactly when it fired.
     */
    const shop = await makeSalon()
    await fillRecent(shop.salonId, shop.chairs[0], 20, 'booking')
    stub.user = { id: 'owner-x', role: 'owner' }

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.serviceId],
    })
    expect(result.ok, 'customer bookings must not spend the owner’s budget').toBe(true)
  })

  it('still stops a flood of walk-ins from this endpoint', async () => {
    const shop = await makeSalon()
    await fillRecent(shop.salonId, shop.chairs[0], 12, 'walkin')
    stub.user = { id: 'owner-x', role: 'owner' }

    const result = await addWalkIn(shop.salonId, {
      customerName: 'Walk-in',
      serviceIds: [shop.serviceId],
    })
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('RATE_LIMITED')
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   A5 — cancelByCustomer checks legality before lead time
   ═══════════════════════════════════════════════════════════════════════ */

describe('cancelByCustomer', () => {
  async function seed(over: {
    salonId: string
    chairId: string
    status: 'confirmed' | 'completed' | 'cancelled_by_salon' | 'in_progress'
    startsAt: Date
    serial: number
  }) {
    const [row] = await db
      .insert(appointments)
      .values({
        salonId: over.salonId,
        staffId: over.chairId,
        customerId: 'customer-1',
        customerName: 'Rana',
        kind: 'booking',
        status: over.status,
        startsAt: over.startsAt,
        endsAt: new Date(over.startsAt.getTime() + 30 * MIN),
        localDate: LOCAL_DATE,
        serial: over.serial,
        totalMinor: 25000,
      })
      .returning({ id: appointments.id })
    return row.id
  }

  it('says ILLEGAL_TRANSITION, not TOO_LATE, for a haircut that already happened', async () => {
    /*
     * THE BUG, and the reason the order of two `if`s matters. A completed visit
     * always started more than 60 minutes ago, so the lead-time check fired
     * first and every one of these came back TOO_LATE — "call the shop" — about
     * a haircut the customer had already had and paid for. Blueprint §6.6 wants
     * the 409-shaped ILLEGAL_TRANSITION: the request does not make sense, it is
     * not merely late.
     */
    stub.user = { id: 'customer-1', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'completed',
      startsAt: at('10:00'),
      serial: 1,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('ILLEGAL_TRANSITION')
  })

  it('says ILLEGAL_TRANSITION for a visit already in the chair', async () => {
    stub.user = { id: 'customer-1', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'in_progress',
      startsAt: at('11:55'),
      serial: 2,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok === false && result.code).toBe('ILLEGAL_TRANSITION')
  })

  it('says ILLEGAL_TRANSITION for one the salon already cancelled, even hours ahead', async () => {
    // Terminal is terminal: being early does not make a dead row cancellable.
    stub.user = { id: 'customer-1', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'cancelled_by_salon',
      startsAt: at('18:00'),
      serial: 3,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok === false && result.code).toBe('ILLEGAL_TRANSITION')
  })

  it('still says TOO_LATE for a legal cancellation inside the hour', async () => {
    // The lead-time rule has not gone anywhere — it just runs second now.
    stub.user = { id: 'customer-1', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'confirmed',
      startsAt: at('12:30'),
      serial: 4,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.code).toBe('TOO_LATE')
    expect((await apptById(id)).status, 'nothing was written').toBe('confirmed')
  })

  it('cancels a booking that is far enough out', async () => {
    stub.user = { id: 'customer-1', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'confirmed',
      startsAt: at('16:00'),
      serial: 5,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok).toBe(true)
    const row = await apptById(id)
    expect(row.status).toBe('cancelled_by_customer')
    expect(row.cancelReason).toBe('customer')
  })

  it('gives NOT_FOUND for somebody else’s booking', async () => {
    stub.user = { id: 'customer-2', role: 'customer' }
    const shop = await makeSalon()
    const id = await seed({
      salonId: shop.salonId,
      chairId: shop.chairs[0],
      status: 'confirmed',
      startsAt: at('16:00'),
      serial: 6,
    })

    const result = await cancelByCustomer(id)
    expect(result.ok === false && result.code).toBe('NOT_FOUND')
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   B4 — notifications actually get produced
   ═══════════════════════════════════════════════════════════════════════ */

describe('notification producers', () => {
  async function feed(userId: string) {
    return db.select().from(notifications).where(eq(notifications.userId, userId))
  }

  it('tells the customer when the owner accepts, and again when the chair is ready', async () => {
    const shop = await makeSalon({ autoConfirm: false })
    const customerId = await asNewCustomer()
    const booked = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('16:00').toISOString(),
    })
    expect(booked.ok).toBe(true)
    const appointmentId = booked.ok === true ? booked.appointmentId : ''

    // autoConfirm off → the row is `pending`, and silence is correct: telling
    // somebody their booking is confirmed while it is not is worse than nothing.
    expect(
      (await feed(customerId)).filter((n) => n.type === 'booking.confirmed'),
    ).toHaveLength(0)

    stub.user = { id: 'owner-x', role: 'owner' }
    const accepted = await acceptBooking({ salonId: shop.salonId, appointmentId })
    expect(accepted.ok).toBe(true)

    const confirmed = (await feed(customerId)).filter(
      (n) => n.type === 'booking.confirmed',
    )
    expect(confirmed).toHaveLength(1)
    expect(confirmed[0].title).toBe('Booking confirmed')
    expect(confirmed[0].body).toContain(`Shop ${fixtureCount}`)
    expect(confirmed[0].readAt, 'a new notification is unread').toBeNull()
    expect(confirmed[0].data).toMatchObject({ appointmentId, salonId: shop.salonId })

    const started = await startService({ salonId: shop.salonId, appointmentId })
    expect(started.ok).toBe(true)
    const turn = (await feed(customerId)).filter((n) => n.type === 'queue.yourTurn')
    expect(turn, 'the one notification that has to arrive on time').toHaveLength(1)
  })

  it('says nothing to nobody for an owner-typed walk-in', async () => {
    // `customerId` is null on those rows. A notification with no recipient is
    // not an error, it is a no-op.
    const shop = await makeSalon()
    stub.user = { id: 'owner-x', role: 'owner' }

    const added = await addWalkIn(shop.salonId, {
      customerName: 'Off the street',
      serviceIds: [shop.serviceId],
    })
    expect(added.ok).toBe(true)

    const before = (await db.select().from(notifications)).length
    const started = await startService({
      salonId: shop.salonId,
      appointmentId: added.ok === true ? added.appointmentId : '',
    })
    expect(started.ok).toBe(true)
    expect((await db.select().from(notifications)).length).toBe(before)
  })

  it('confirms straight away when the shop auto-confirms', async () => {
    const shop = await makeSalon({ autoConfirm: true })
    const customerId = await asNewCustomer('Tariq')

    const booked = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('17:00').toISOString(),
    })
    expect(booked.ok).toBe(true)

    const rows = (await feed(customerId)).filter((n) => n.type === 'booking.confirmed')
    expect(rows).toHaveLength(1)
    expect(rows[0].body).toContain('serial')
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   The snapshots and the money, still intact after all of the above
   ═══════════════════════════════════════════════════════════════════════ */

describe('createBooking — the invariants that must not have moved', () => {
  it('recomputes price and duration from the DB and snapshots them onto the items', async () => {
    const shop = await makeSalon({ bufferMin: 10 })
    await asNewCustomer()

    const result = await createBooking({
      salonId: shop.salonId,
      serviceIds: [shop.serviceId],
      startsAt: at('15:00').toISOString(),
    })
    expect(result.ok).toBe(true)
    const id = result.ok === true ? result.appointmentId : ''

    const row = await apptById(id)
    expect(row.totalMinor, 'price comes from the services table, never the client').toBe(25000)
    // 30 minutes of work plus the shop's 10-minute cleanup buffer.
    expect(row.endsAt.getTime() - row.startsAt.getTime()).toBe(40 * MIN)
    expect(row.status).toBe('confirmed')
    expect(row.serial).toBe(1)
    expect(row.customerName, 'the name is a snapshot, not a join').toBe('Rana')

    const items = await db
      .select()
      .from(appointmentItems)
      .where(eq(appointmentItems.appointmentId, id))
    expect(items).toHaveLength(1)
    // The buffer is part of how long the chair is held, never part of an item.
    expect(items[0].durationMinSnapshot).toBe(30)
    expect(items[0].priceMinorSnapshot).toBe(25000)

    // A later price edit must not rewrite what this customer was quoted.
    await db
      .update(services)
      .set({ priceMinor: 40000 })
      .where(and(eq(services.id, shop.serviceId)))
    const after = await db
      .select()
      .from(appointmentItems)
      .where(eq(appointmentItems.appointmentId, id))
    expect(after[0].priceMinorSnapshot).toBe(25000)
  })
})

/* ═══════════════════════════════════════════════════════════════════════
   A6 — the nearby list sweeps before it reads
   ═══════════════════════════════════════════════════════════════════════ */

describe('findNearbySalons — lazy housekeeping', () => {
  it('resolves a forgotten in_progress row before it can poison the ranking', async () => {
    /*
     * `/home` was the ONE getLiveStatus caller that skipped housekeeping. Vercel
     * Hobby runs cron at most once a day, so a row abandoned mid-cut four hours
     * ago sat there holding a chair — and the wait board, which is the entire
     * product, quoted a wait for a chair that had been empty since lunchtime.
     *
     * The sweep is batched across every salon on the page: three UPDATEs for a
     * full list of fifty, which is what makes it affordable on a screen polled
     * every 20 seconds.
     */
    const shop = await makeSalon()
    const abandoned = new Date(NOW.getTime() - (STALE_IN_PROGRESS_MIN + 60) * MIN)

    const [row] = await db
      .insert(appointments)
      .values({
        salonId: shop.salonId,
        staffId: shop.chairs[0],
        customerName: 'Forgotten',
        kind: 'walkin',
        status: 'in_progress',
        startsAt: abandoned,
        endsAt: new Date(abandoned.getTime() + 30 * MIN),
        startedAt: abandoned,
        localDate: LOCAL_DATE,
        serial: 950,
        totalMinor: 25000,
      })
      .returning({ id: appointments.id })

    const found = await findNearbySalons({
      lat: 23.8103,
      lng: 90.4125,
      radiusM: 3000,
      sort: 'soonest',
      now: NOW,
    })

    const mine = found.find((s) => s.id === shop.salonId)
    expect(mine, 'the salon is on the page').toBeDefined()

    const after = await apptById(row.id)
    expect(after.status, 'swept on read, not on a cron').toBe('completed')
    // Completed at start + expected, never at `now` — an abandoned row must not
    // poison the duration actuals a future estimator would learn from.
    expect(after.completedAt).not.toBeNull()
    expect(after.completedAt!.getTime()).toBeLessThan(NOW.getTime())

    // …and the chair the abandoned row was holding is free again.
    expect(mine!.live.freeChairs).toBe(1)
    expect(mine!.live.waitMin).toBe(0)
  })
})
