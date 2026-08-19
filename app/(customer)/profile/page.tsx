import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { and, desc, eq, gt, isNull, notInArray, sql } from 'drizzle-orm'
import { formatInTimeZone } from 'date-fns-tz'
import type { ProfileActivity } from '@/components/profile/ActivityCard'
import type { ProfileSession } from '@/components/profile/DeviceList'
import type { ProfileGreeting } from '@/components/profile/ProfileHero'
import type { RecentVisit } from '@/components/profile/RecentVisits'
import type { AdminContext, OwnerContext } from '@/components/profile/RoleBand'
import { ProfileScreen, type PendingReview } from '@/components/profile/ProfileScreen'
import { describeUserAgent } from '@/components/profile/userAgent'
import { auth } from '@/lib/auth/auth'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  account,
  appointments,
  reviews,
  salons,
  session,
  user as userTable,
  type Role,
} from '@/lib/db/schema'
import { getLocaleAndT, getT } from '@/lib/i18n/server'
import { localiseDigits, type Locale } from '@/lib/i18n'
import { DEFAULT_TIMEZONE } from '@/lib/constants'
import { formatMoney } from '@/lib/utils/money'
import { formatDateTime, formatDayLabel, localDateFor } from '@/lib/utils/time'

/**
 * /profile — one account screen, shared by all three roles.
 *
 * Everything on it is a Server Component read; every change on it is a Server
 * Action (blueprint §3). The reads below run in parallel, are each a single
 * aggregate or a single indexed scan, and there is no per-row follow-up
 * anywhere — the activity tiles are one grouped query, not six counts.
 *
 * The role-specific read is the only conditional one. A customer pays for
 * nothing extra: `loadOwnerContext` runs only for an owner and
 * `loadAdminContext` only for an admin, so the shared route does not become
 * three routes' worth of work for everybody.
 *
 * Dates and money are formatted HERE, in the reader's locale, rather than in
 * the client components: the locale lives in a cookie, so a server render
 * already knows it, and formatting on the client would mean Latin digits for
 * one frame and Bangla the next. Raw COUNTS are passed through unformatted,
 * because those localise with `n()` next to the words they belong to.
 */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('profile.title') }
}

/** The account screen shows session data, so it is never statically rendered. */
export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const user = await requireUser()
  const { locale } = await getLocaleAndT()
  const now = new Date()

  // Better Auth types additional fields loosely; narrow once, here, so nothing
  // downstream has to guess.
  const role: Role = user.role === 'owner' || user.role === 'admin' ? user.role : 'customer'

  // ⚠ The LIVE session, not the 5-minute cookie cache: this is what marks one
  // row in the device list as "this device", and a stale id would put the badge
  // on the wrong phone.
  const live = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  })
  const currentSessionId = live?.session.id ?? null

  const [
    activity,
    recent,
    sessionRows,
    hasPassword,
    ownsSalon,
    pendingReview,
    ownerSalon,
    adminCounts,
  ] = await Promise.all([
    loadActivity(user.id, locale),
    loadRecentVisits(user.id, locale),
    loadSessions(user.id, now),
    hasCredentialAccount(user.id),
    ownsAnySalon(user.id),
    findVisitToReview(user.id),
    role === 'owner' ? loadOwnerContext(user.id, now) : Promise.resolve(null),
    role === 'admin' ? loadAdminContext() : Promise.resolve(null),
  ])

  const sessions: ProfileSession[] = sessionRows.map((row) => {
    const { browser, platform } = describeUserAgent(row.userAgent)
    return {
      id: row.id,
      isCurrent: row.id === currentSessionId,
      browser,
      platform,
      isPhone: platform === 'Android' || platform === 'iOS',
      ipAddress: row.ipAddress,
      lastSeen: formatDateTime(row.updatedAt, DEFAULT_TIMEZONE, locale),
    }
  })

  return (
    <div className="flex flex-col gap-5 py-4 lg:gap-6 lg:pt-8">
      <ProfileScreen
        user={{
          name: user.name,
          email: user.email,
          phone: user.phone ?? null,
          role,
          memberSince: memberSinceLabel(user.createdAt, locale),
          greeting: greetingFor(now),
        }}
        activity={activity}
        recent={recent}
        sessions={sessions}
        hasPassword={hasPassword}
        ownsSalon={ownsSalon}
        hasLiveBooking={activity.upcoming > 0}
        ownerSalon={ownerSalon}
        adminCounts={adminCounts}
        pendingReview={pendingReview}
      />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Reads
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Which hello to use.
 *
 * `Asia/Dhaka`, not the reader's clock: every salon and every customer in this
 * product is in Bangladesh, and a phone left on the wrong timezone would
 * otherwise be greeted with "Good morning" at dinner. Deciding it on the
 * server also means the wording cannot flip one frame after hydration.
 */
function greetingFor(now: Date): ProfileGreeting {
  const hour = Number(formatInTimeZone(now, DEFAULT_TIMEZONE, 'H'))
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  if (hour < 21) return 'evening'
  return 'night'
}

/**
 * `February 2026`. Month and year, never a day: "member since" is a fact about
 * loyalty, not an appointment, and the exact minute somebody signed up is noise.
 *
 * The customer row carries no timezone of its own, so it renders in
 * `DEFAULT_TIMEZONE` — every salon in this product is on Asia/Dhaka, which is
 * also the schema default for `salons.timezone`.
 */
function memberSinceLabel(createdAt: Date, locale: Locale): string {
  return localiseDigits(formatInTimeZone(createdAt, DEFAULT_TIMEZONE, 'MMMM yyyy'), locale)
}

/**
 * Everything the activity tiles show, in two aggregates.
 *
 * `filter (where …)` keeps it to one pass over `appointments_customer_idx`
 * instead of five round trips. `upcoming` uses the DATABASE's clock so a phone
 * with a wrong date cannot change what it says — and it is the same predicate
 * `deleteAccount` re-checks before it will remove the account.
 *
 * Spent counts COMPLETED visits only: a cancelled booking cost nobody anything,
 * and a pending one has not happened yet.
 */
async function loadActivity(userId: string, locale: Locale): Promise<ProfileActivity> {
  const [counts, reviewCount] = await Promise.all([
    db
      .select({
        bookings: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${appointments.status} = 'completed'))::int`,
        upcoming: sql<number>`(count(*) filter (where ${appointments.status} in ('pending','confirmed','in_progress') and ${appointments.endsAt} > now()))::int`,
        salons: sql<number>`(count(distinct ${appointments.salonId}))::int`,
        spentMinor: sql<number>`(coalesce(sum(${appointments.totalMinor}) filter (where ${appointments.status} = 'completed'), 0))::int`,
      })
      .from(appointments)
      .where(eq(appointments.customerId, userId)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(eq(reviews.customerId, userId)),
  ])

  const row = counts[0]
  return {
    bookings: row?.bookings ?? 0,
    completed: row?.completed ?? 0,
    upcoming: row?.upcoming ?? 0,
    salons: row?.salons ?? 0,
    reviews: reviewCount[0]?.n ?? 0,
    // Money is integer minor units everywhere; format only at the edge.
    spent: formatMoney(row?.spentMinor ?? 0, locale),
  }
}

/**
 * The last four serial stubs.
 *
 * Ordered by `starts_at`, which is the leading-edge column of
 * `appointments_customer_idx (customer_id, starts_at)` — so this is an index
 * scan that stops after four rows, not a sort of a customer's whole history.
 *
 * Everything selected is a SNAPSHOT: the serial, the salon-local date and the
 * total charged at the time. A later price edit does not rewrite any of it
 * (blueprint §4.2), which is exactly what makes these safe to show as history.
 * The salon name is joined live on purpose — a shop that renamed itself should
 * be remembered by the name on its signboard today.
 */
async function loadRecentVisits(userId: string, locale: Locale): Promise<RecentVisit[]> {
  const rows = await db
    .select({
      appointmentId: appointments.id,
      serial: appointments.serial,
      localDate: appointments.localDate,
      totalMinor: appointments.totalMinor,
      salonName: salons.name,
      timezone: salons.timezone,
    })
    .from(appointments)
    .innerJoin(salons, eq(salons.id, appointments.salonId))
    .where(and(eq(appointments.customerId, userId), eq(appointments.status, 'completed')))
    .orderBy(desc(appointments.startsAt))
    .limit(4)

  return rows.map((row) => ({
    appointmentId: row.appointmentId,
    salonName: row.salonName,
    // Raw: the numerals localise beside the words, in the client component.
    serial: row.serial,
    date: formatDayLabel(row.localDate, row.timezone, locale),
    total: formatMoney(row.totalMinor, locale),
  }))
}

/**
 * Live sessions only. An expired row is not a signed-in device, and listing one
 * would invite the customer to "sign out" something that is already gone.
 *
 * ⚠ `session.token` is deliberately NOT selected. It is a credential; revoking
 * takes the row id and the action re-scopes it to the session user.
 */
async function loadSessions(userId: string, now: Date) {
  return db
    .select({
      id: session.id,
      updatedAt: session.updatedAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.updatedAt))
    .limit(20)
}

/** No credential row means no password to change — the card says so instead. */
async function hasCredentialAccount(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
    .limit(1)
  return row !== undefined
}

/** `salons.owner_id` cascades, so an owner can never delete themselves here. */
async function ownsAnySalon(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: salons.id })
    .from(salons)
    .where(eq(salons.ownerId, userId))
    .limit(1)
  return row !== undefined
}

/**
 * The owner's own shop, and how busy it is today.
 *
 * One owner may hold many salons; the dashboard shows the oldest one, so this
 * band names the same shop rather than a different one — landing on a profile
 * that says "Raat Din" and a board that says "New Look" would be worse than
 * saying nothing.
 *
 * The count is salon-LOCAL: `local_date` is the column serial numbers reset
 * against, so "today" here is the same today the board draws, even for a shop
 * that trades past midnight. Cancellations are excluded — a booking that was
 * called off is not a person on the board. `appointments_salon_date_idx`
 * covers the predicate exactly.
 */
async function loadOwnerContext(userId: string, now: Date): Promise<OwnerContext | null> {
  const [salon] = await db
    .select({
      id: salons.id,
      name: salons.name,
      area: salons.area,
      status: salons.status,
      isOpenNow: salons.isOpenNow,
      timezone: salons.timezone,
    })
    .from(salons)
    .where(eq(salons.ownerId, userId))
    .orderBy(salons.createdAt)
    .limit(1)

  if (!salon) return null

  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        eq(appointments.salonId, salon.id),
        eq(appointments.localDate, localDateFor(now, salon.timezone)),
        notInArray(appointments.status, ['cancelled_by_customer', 'cancelled_by_salon']),
      ),
    )

  return {
    salonName: salon.name,
    salonArea: salon.area,
    status: salon.status,
    isOpenNow: salon.isOpenNow,
    todayCount: row?.n ?? 0,
  }
}

/**
 * What an admin looks after, in two aggregates.
 *
 * `active` and `pending` are the two numbers the panel is actually about: what
 * is on the board, and what is waiting for a human to look at it. Both come
 * from one pass over `salons`; the head count is a second scan of `user`.
 * Neither is on the hot path for anyone but an admin, which is why this whole
 * function is skipped for the other two roles.
 */
async function loadAdminContext(): Promise<AdminContext> {
  const [salonCounts, people] = await Promise.all([
    db
      .select({
        live: sql<number>`(count(*) filter (where ${salons.status} = 'active'))::int`,
        waiting: sql<number>`(count(*) filter (where ${salons.status} = 'pending'))::int`,
      })
      .from(salons),
    db.select({ n: sql<number>`count(*)::int` }).from(userTable),
  ])

  return {
    liveSalons: salonCounts[0]?.live ?? 0,
    pendingSalons: salonCounts[0]?.waiting ?? 0,
    people: people[0]?.n ?? 0,
  }
}

/**
 * The most recent finished visit that has no review on it.
 *
 * The anti-join is what stops the prompt nagging: once a review exists, the row
 * stops coming back, on every device, without any client-side memory. The
 * "Close" flag in localStorage only covers the case where the customer decided
 * not to review at all.
 */
async function findVisitToReview(userId: string): Promise<PendingReview | null> {
  const [row] = await db
    .select({
      appointmentId: appointments.id,
      salonName: salons.name,
    })
    .from(appointments)
    .innerJoin(salons, eq(salons.id, appointments.salonId))
    .leftJoin(reviews, eq(reviews.appointmentId, appointments.id))
    .where(
      and(
        eq(appointments.customerId, userId),
        eq(appointments.status, 'completed'),
        isNull(reviews.id),
      ),
    )
    .orderBy(desc(appointments.completedAt))
    .limit(1)

  return row ?? null
}
