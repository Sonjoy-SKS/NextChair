'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { requireSalonOwner, requireUserAction } from '@/lib/auth/guards'
import { DEFAULT_TIMEZONE } from '@/lib/constants'
import { db } from '@/lib/db'
import { salonHours, salons } from '@/lib/db/schema'
import { getPublishState } from '@/lib/salon/publish'
import {
  fail,
  failWith,
  isUniqueViolation,
  ok,
  toActionError,
  type ActionResult,
} from '@/lib/utils/errors'
import {
  createSalonSchema,
  fieldErrors,
  saveHoursSchema,
  setSalonLocationSchema,
  setSalonOpenSchema,
  submitForReviewSchema,
  updateSalonDetailsSchema,
  updateSalonSettingsSchema,
  updateSalonCoverSchema,
} from '@/lib/validation/salon'

/**
 * ⚠ SECURITY — read before adding an action to this file.
 *
 * Every owner Server Action begins with `requireSalonOwner(input.salonId)`. A
 * `salonId` arriving from the client is just a string somebody typed; it is
 * never evidence of ownership. The guard re-reads the row and compares
 * `ownerId` against the SESSION user, so a hand-edited request body naming
 * another owner's salon gets `AuthzError('FORBIDDEN')` before a single write.
 *
 * Everything after the guard uses `salon.id` — the id the DATABASE confirmed —
 * never `input.salonId` again.
 *
 * Expected failures are returned, not thrown (`ok` / `fail` / `failWith`). The
 * try/catch is for genuine bugs, and `toActionError` is what stops one reaching
 * the user as a stack trace.
 *
 * Note there is no `redirect()` in here. `redirect` works by throwing, and the
 * catch below would swallow it into a SERVER error — navigation is the caller's
 * job, after it reads `ok: true`.
 */

/* ── create ─────────────────────────────────────────────────────────────── */

/** All seven weekdays, open, so `salon_hours` is never partially populated. */
const DEFAULT_OPENS_AT = '10:00'
const DEFAULT_CLOSES_AT = '21:00'
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/** Four url-safe characters. Enough to break a collision, short enough to type. */
function shortSuffix(): string {
  return Math.random().toString(36).slice(2, 6)
}

async function findFreeSlug(name: string, area: string | null): Promise<string | null> {
  const base = slugify([name, area].filter(Boolean).join(' ')) || 'salon'
  const candidates = [base, ...Array.from({ length: 4 }, () => `${base}-${shortSuffix()}`)]

  for (const candidate of candidates) {
    const [taken] = await db
      .select({ id: salons.id })
      .from(salons)
      .where(eq(salons.slug, candidate))
      .limit(1)
    if (!taken) return candidate
  }
  return null
}

/**
 * Creates the owner's salon. There is no `salonId` to guard here — the row does
 * not exist yet — so the guard is the session itself: `ownerId` is taken from
 * the logged-in user and an `ownerId` in the input is ignored entirely.
 */
export async function createSalon(
  input: unknown,
): Promise<ActionResult<{ salonId: string; slug: string }>> {
  try {
    const user = await requireUserAction()
    // A customer account cannot own a salon. Admins can, for support.
    if (user.role === 'customer') return failWith('FORBIDDEN')

    const parsed = createSalonSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const slug = await findFreeSlug(data.name, data.area)
    if (!slug) return fail('CONFLICT', 'onb.slugTaken')

    const salonId = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(salons)
        .values({
          ownerId: user.id, // ← from the SESSION. Never from the input.
          name: data.name,
          slug,
          phone: data.phone,
          area: data.area,
          city: data.city,
          addressLine: data.addressLine,
          about: data.about,
          timezone: DEFAULT_TIMEZONE,
          status: 'draft',
          // ⚠ COORDINATE ORDER — see the long comment on setSalonLocation below.
          // lat is the −90..90 one; lng is the −180..180 one.
          lat: data.lat ?? null,
          lng: data.lng ?? null,
        })
        .returning({ id: salons.id })

      // All seven rows, always. A missing weekday would read as "no hours" to
      // the slot engine rather than as "closed", which are different answers.
      await tx.insert(salonHours).values(
        WEEKDAYS.map((weekday) => ({
          salonId: row.id,
          weekday,
          opensAt: DEFAULT_OPENS_AT,
          closesAt: DEFAULT_CLOSES_AT,
          isClosed: false,
        })),
      )

      return row.id
    })

    revalidatePath('/dashboard', 'layout')
    return ok({ salonId, slug })
  } catch (error) {
    // Two owners naming their shop the same thing in the same second.
    if (isUniqueViolation(error)) return fail('CONFLICT', 'onb.slugTaken')
    return toActionError(error)
  }
}

/* ── details ────────────────────────────────────────────────────────────── */

export async function updateSalonDetails(input: unknown): Promise<ActionResult> {
  try {
    const parsed = updateSalonDetailsSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db
      .update(salons)
      .set({
        name: data.name,
        phone: data.phone,
        area: data.area,
        city: data.city,
        addressLine: data.addressLine,
        about: data.about,
        updatedAt: new Date(),
      })
      .where(eq(salons.id, salon.id))

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ── booking settings ───────────────────────────────────────────────────── */

export async function updateSalonSettings(input: unknown): Promise<ActionResult> {
  try {
    const parsed = updateSalonSettingsSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db
      .update(salons)
      .set({
        autoConfirm: data.autoConfirm,
        acceptsWalkins: data.acceptsWalkins,
        slotStepMin: data.slotStepMin,
        bufferMin: data.bufferMin,
        minLeadMin: data.minLeadMin,
        updatedAt: new Date(),
      })
      .where(eq(salons.id, salon.id))

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * The cover photo, saved on its own.
 *
 * Kept separate from `updateSalonSettings` deliberately — see the note on
 * `updateSalonCoverSchema`. A photo the owner cannot fix must never be able to
 * block a booking rule they can.
 */
export async function updateSalonCover(input: unknown): Promise<ActionResult> {
  try {
    const parsed = updateSalonCoverSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db
      .update(salons)
      .set({ coverImageUrl: data.coverImageUrl, updatedAt: new Date() })
      .where(eq(salons.id, salon.id))

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ── the pin ────────────────────────────────────────────────────────────── */

/**
 * ⚠⚠ COORDINATE ORDER. Half the bugs in any geo feature are the next two lines.
 *
 * The blueprint (§4.2, §6.4) specified a PostGIS `geometry(Point,4326)` written
 * as `ST_SetSRID(ST_MakePoint(lng, lat), 4326)` — **LONGITUDE FIRST**. PostGIS
 * ships with no zero-install Postgres, so this project instead keeps two plain
 * `double precision` columns and computes distance with the `cube` +
 * `earthdistance` contrib pair, whose `ll_to_earth(lat, lng)` takes
 * **LATITUDE FIRST** — the opposite order to `ST_MakePoint`.
 *
 * Leaflet is `[lat, lng]` too. So everywhere above the SQL line a point is
 * `{ lat, lng }`, and the mapping here is the boring one:
 *
 *     data.lat  (−90 … 90)   →  salons.lat
 *     data.lng  (−180 … 180) →  salons.lng
 *
 * If someone ever restores PostGIS, the point is built from these two columns
 * the OTHER way round: `ST_MakePoint(lng, lat)`.
 */
export async function setSalonLocation(input: unknown): Promise<ActionResult> {
  try {
    const parsed = setSalonLocationSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db
      .update(salons)
      .set({
        lat: data.lat, // latitude  → lat
        lng: data.lng, // longitude → lng
        updatedAt: new Date(),
      })
      .where(eq(salons.id, salon.id))

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ── the master switch ──────────────────────────────────────────────────── */

/**
 * The owner's manual open/closed switch. `OpenSwitch` calls this optimistically
 * and rolls the UI back if it returns anything but `ok` — an owner on a phone
 * that just lost signal must not be left believing the shop is open.
 */
export async function setSalonOpen(input: unknown): Promise<ActionResult<{ isOpenNow: boolean }>> {
  try {
    const parsed = setSalonOpenSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db
      .update(salons)
      .set({ isOpenNow: data.isOpenNow, updatedAt: new Date() })
      .where(eq(salons.id, salon.id))

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok({ isOpenNow: data.isOpenNow })
  } catch (error) {
    return toActionError(error)
  }
}

/* ── opening hours ──────────────────────────────────────────────────────── */

/**
 * Writes all seven weekdays. Hours are a wall clock plus a weekday, never a
 * timestamp — that is what keeps a shop open till 1 AM from spilling its
 * bookings into the wrong `localDate`.
 *
 * There is no hours-row id in the input: the rows are addressed by
 * (salonId, weekday), and `salonId` has already been proved to belong to the
 * session user. So there is no child row here for a caller to forge.
 */
export async function saveHours(input: unknown): Promise<ActionResult> {
  try {
    const parsed = saveHoursSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    const data = parsed.data

    const salon = await requireSalonOwner(data.salonId)

    await db.transaction(async (tx) => {
      for (const day of data.days) {
        await tx
          .insert(salonHours)
          .values({
            salonId: salon.id,
            weekday: day.weekday,
            opensAt: day.opensAt,
            closesAt: day.closesAt,
            isClosed: day.isClosed,
          })
          .onConflictDoUpdate({
            target: [salonHours.salonId, salonHours.weekday],
            set: {
              opensAt: day.opensAt,
              closesAt: day.closesAt,
              isClosed: day.isClosed,
            },
          })
      }
    })

    revalidatePath('/dashboard', 'layout')
    revalidatePath(`/salon/${salon.slug}`)
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ── publish ────────────────────────────────────────────────────────────── */

/**
 * draft → pending. The checklist in the UI is a courtesy; this re-runs the very
 * same `getPublishState` on the server, because a client-side checklist is UX,
 * not a gate.
 */
export async function submitForReview(input: unknown): Promise<ActionResult<{ status: string }>> {
  try {
    const parsed = submitForReviewSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))

    const salon = await requireSalonOwner(parsed.data.salonId)

    // Already in the queue: say so instead of pretending something happened.
    if (salon.status === 'pending') return ok({ status: salon.status })
    if (salon.status !== 'draft') return fail('CONFLICT', 'err.conflict')

    const state = await getPublishState(salon)
    if (!state.ready) return failWith('INCOMPLETE')

    await db
      .update(salons)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(and(eq(salons.id, salon.id), eq(salons.status, 'draft')))

    revalidatePath('/dashboard', 'layout')
    return ok({ status: 'pending' })
  } catch (error) {
    return toActionError(error)
  }
}
