import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { and, asc, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  appointments,
  reviews,
  salonHours,
  salons,
  services,
  staff,
} from '@/lib/db/schema'
import { SalonHeader } from '@/components/salon/SalonHeader'
import { SalonScreen } from '@/components/salon/SalonScreen'
import { type ServiceOption } from '@/components/salon/ServicePicker'
import { SalonTabs } from '@/components/salon/SalonTabs'
import { getLiveStatus } from '@/lib/availability/live'
import type { AppointmentInput, HoursInput, StaffInput } from '@/lib/availability/types'
import { localDateFor, weekdayFor } from '@/lib/utils/time'

/**
 * The salon page (design-system §5.2). A Server Component: it reads Drizzle
 * directly, because a Route Handler exists only where the client has to trigger
 * the read itself (blueprint §3).
 *
 * Everything below the fold is quiet. The two loud things — the wait badge and
 * NOW SERVING — live in `SalonHeader`, which is the only client island here
 * besides the picker and the tabs.
 */

const LIVE_WINDOW_H = 12
const RECENT_REVIEWS = 5

type Params = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const [salon] = await db
    .select({ name: salons.name, area: salons.area })
    .from(salons)
    .where(and(eq(salons.slug, slug), eq(salons.status, 'active')))
    .limit(1)

  if (!salon) return {}
  return { title: salon.name, description: [salon.name, salon.area].filter(Boolean).join(' · ') }
}

export default async function SalonPage({ params }: Params) {
  const { slug } = await params

  const [salon] = await db.select().from(salons).where(eq(salons.slug, slug)).limit(1)

  // A suspended or draft salon is not "forbidden", it is simply not listed.
  if (!salon || salon.status !== 'active') notFound()

  const now = new Date()

  const [menu, hours, chairs, recentReviews, rating] = await Promise.all([
    db
      .select({
        id: services.id,
        name: services.name,
        nameBn: services.nameBn,
        description: services.description,
        durationMin: services.durationMin,
        priceMinor: services.priceMinor,
      })
      .from(services)
      .where(and(eq(services.salonId, salon.id), eq(services.isActive, true)))
      .orderBy(asc(services.sortOrder), asc(services.name)),

    db
      .select({
        weekday: salonHours.weekday,
        opensAt: salonHours.opensAt,
        closesAt: salonHours.closesAt,
        isClosed: salonHours.isClosed,
      })
      .from(salonHours)
      .where(eq(salonHours.salonId, salon.id)),

    db
      .select({ id: staff.id, name: staff.name, isActive: staff.isActive })
      .from(staff)
      .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true))),

    db
      .select({
        id: reviews.id,
        customerName: reviews.customerName,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .where(eq(reviews.salonId, salon.id))
      .orderBy(desc(reviews.createdAt))
      .limit(RECENT_REVIEWS),

    db
      .select({
        avg: sql<number | null>`AVG(${reviews.rating})::float8`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.salonId, salon.id)),
  ])

  const live = await loadLive(salon.id, chairs, hours, now, {
    timezone: salon.timezone,
    isOpenNow: salon.isOpenNow,
    slotStepMin: salon.slotStepMin,
    bufferMin: salon.bufferMin,
    minLeadMin: salon.minLeadMin,
  })

  const todayWeekday = weekdayFor(now, salon.timezone)
  const today = hours.find((row) => row.weekday === todayWeekday)
  const closesAtToday = today && !today.isClosed ? today.closesAt : null

  const menuOptions: ServiceOption[] = menu

  // `SalonScreen` owns nothing but the layout and the service selection: the
  // header, the menu and the detail tabs below are all rendered here, on the
  // server, and handed over as nodes.
  return (
    <SalonScreen
      salonId={salon.id}
      services={menuOptions}
      initialLive={live}
      bookHref={`/salon/${salon.slug}/book`}
      header={
        <SalonHeader
          salonId={salon.id}
          name={salon.name}
          area={salon.area}
          coverImageUrl={salon.coverImageUrl}
          closesAtToday={closesAtToday}
          ratingAvg={rating[0]?.avg ?? null}
          ratingCount={Number(rating[0]?.count ?? 0)}
          initialLive={live}
          /* The sticky panel carries its own NOW SERVING from `lg` up, and two
             live regions announcing one serial is one too many. */
          nowServingClassName="lg:hidden"
        />
      }
      details={
        <SalonTabs
          about={salon.about}
          phone={salon.phone}
          addressLine={salon.addressLine}
          area={salon.area}
          city={salon.city}
          lat={salon.lat}
          lng={salon.lng}
          name={salon.name}
          timezone={salon.timezone}
          hours={hours}
          todayWeekday={todayWeekday}
          acceptsWalkins={salon.acceptsWalkins}
          reviews={recentReviews.map((review) => ({
            id: review.id,
            customerName: review.customerName,
            rating: review.rating,
            comment: review.comment,
            localDate: localDateFor(review.createdAt, salon.timezone),
          }))}
        />
      }
    />
  )
}

/**
 * The first paint has to carry a real number — a wait board that starts blank
 * and fills in after hydration is a wait board nobody trusts. `SalonHeader`
 * takes it from here and polls every 20 s.
 */
async function loadLive(
  salonId: string,
  chairs: StaffInput[],
  hours: HoursInput[],
  now: Date,
  salon: {
    timezone: string
    isOpenNow: boolean
    slotStepMin: number
    bufferMin: number
    minLeadMin: number
  },
) {
  const windowStart = new Date(now.getTime() - LIVE_WINDOW_H * 3_600_000)
  const windowEnd = new Date(now.getTime() + LIVE_WINDOW_H * 3_600_000)

  const [occupying, activity] = await Promise.all([
    db
      .select({
        id: appointments.id,
        staffId: appointments.staffId,
        status: appointments.status,
        kind: appointments.kind,
        serial: appointments.serial,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        startedAt: appointments.startedAt,
        completedAt: appointments.completedAt,
        expectedMin: sql<number>`COALESCE(
          (SELECT SUM(i.duration_min_snapshot)::int
             FROM appointment_items i
            WHERE i.appointment_id = ${appointments.id}),
          CEIL(EXTRACT(EPOCH FROM (${appointments.endsAt} - ${appointments.startsAt})) / 60)::int)`,
      })
      .from(appointments)
      .where(
        and(
          eq(appointments.salonId, salonId),
          inArray(appointments.status, ['pending', 'confirmed', 'in_progress']),
          gt(appointments.endsAt, windowStart),
          lt(appointments.startsAt, windowEnd),
        ),
      ),

    db.execute<{ last_activity_at: string | null }>(sql`
      SELECT to_char(MAX(GREATEST(a.started_at, a.completed_at)) AT TIME ZONE 'UTC',
                     'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_activity_at
        FROM appointments a
       WHERE a.salon_id = ${salonId}::uuid
    `),
  ])

  const appointmentInput: AppointmentInput[] = occupying.map((row) => ({
    ...row,
    expectedMin: Number(row.expectedMin),
  }))
  const lastSeen = activity.rows[0]?.last_activity_at ?? null

  return getLiveStatus({
    salon: { id: salonId, ...salon },
    staff: chairs,
    salonHours: hours,
    appointments: appointmentInput,
    lastActivityAt: lastSeen === null ? null : new Date(lastSeen),
    now,
  })
}
