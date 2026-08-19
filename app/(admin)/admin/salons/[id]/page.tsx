import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { and, asc, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { formatInTimeZone } from 'date-fns-tz'
import { ArrowLeft, ImageOff } from 'lucide-react'
import { AdminSalonMap } from '@/components/admin/AdminSalonMap'
import { SalonDecisionBar } from '@/components/admin/SalonDecisionBar'
import { SalonStatusPill } from '@/components/admin/SalonStatusPill'
import { STATUS_LABEL_KEY, STATUS_NOTE_KEY } from '@/components/admin/statusLabels'
import {
  ChairsPanel,
  ChecklistPanel,
  ContactPanel,
  HistoryPanel,
  HoursPanel,
  RulesPanel,
  ServicesPanel,
  Tile,
  type AdminService,
  type HistoryEntry,
} from '@/components/admin/SalonPanels'
import { PageTransition } from '@/components/motion'
import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  appointments,
  notifications,
  salonHours,
  salons,
  services,
  staff,
  user,
} from '@/lib/db/schema'
import { getLiveStatus } from '@/lib/availability/live'
import type { AppointmentInput } from '@/lib/availability/types'
import { getPublishState } from '@/lib/salon/publish'
import { getT } from '@/lib/i18n/server'
import { weekdayFor } from '@/lib/utils/time'

/**
 * The salon under review, in full.
 *
 * ⚠ This page exists because approval used to be BLIND. The queue showed a
 * name, an area, an owner and two counts, and there was no second screen — the
 * customer-facing `/salon/[slug]` calls `notFound()` for anything that is not
 * `status: 'active'`, which is exactly every salon an admin needs to look at.
 * So an admin published shops without ever seeing a price, an opening hour, or
 * where the pin actually landed.
 *
 * Everything a customer would see is here, plus the things only a moderator
 * needs: the owner's email and phone, the publish checklist, the booking rules,
 * and what has already been decided.
 */

export const dynamic = 'force-dynamic'

const LIVE_WINDOW_H = 12
const HISTORY_LIMIT = 8

type PageProps = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const t = await getT()

  // A bad id here must produce a title, not an exception in metadata generation.
  if (!isUuid(id)) return { title: t('admin.title') }

  const [salon] = await db
    .select({ name: salons.name })
    .from(salons)
    .where(eq(salons.id, id))
    .limit(1)

  return { title: salon ? `${salon.name} · ${t('admin.title')}` : t('admin.title') }
}

export default async function AdminSalonDetailPage({ params }: PageProps) {
  const { id } = await params
  const t = await getT()

  // Re-checked here, not only in the layout: this reads an owner's contact
  // details, which is the kind of thing a leaked URL should never hand over.
  await requireAdmin()

  if (!isUuid(id)) return <NotHere />

  const [row] = await db
    .select({
      salon: salons,
      ownerName: user.name,
      ownerEmail: user.email,
      ownerPhone: user.phone,
    })
    .from(salons)
    .innerJoin(user, eq(user.id, salons.ownerId))
    .where(eq(salons.id, id))
    .limit(1)

  if (!row) return <NotHere />

  const { salon } = row
  const now = new Date()

  const [menu, hiddenCount, hours, chairs, history, publish] = await Promise.all([
    db
      .select({
        id: services.id,
        name: services.name,
        nameBn: services.nameBn,
        priceMinor: services.priceMinor,
        durationMin: services.durationMin,
      })
      .from(services)
      .where(and(eq(services.salonId, salon.id), eq(services.isActive, true)))
      .orderBy(asc(services.sortOrder), asc(services.name)),

    db
      .select({ n: sql<number>`count(*)::int` })
      .from(services)
      .where(and(eq(services.salonId, salon.id), eq(services.isActive, false))),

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
      .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true)))
      .orderBy(asc(staff.sortOrder), asc(staff.name)),

    loadHistory(salon.id, salon.ownerId),

    // The same function the owner's own publish checklist runs, so admin and
    // owner can never be looking at two different answers to "is this ready?"
    getPublishState(salon),
  ])

  const live = await loadLive(salon.id, chairs, hours, now, salon)
  const todayWeekday = weekdayFor(now, salon.timezone)
  const place = [salon.area, salon.city].filter(Boolean).join(', ')

  const fmt = (instant: Date) =>
    formatInTimeZone(instant, salon.timezone, 'd MMM yyyy, h:mm a')

  return (
    <PageTransition className="flex flex-col gap-6">
      <Link
        href="/admin/salons"
        className="t-meta text-slate hover:text-ink inline-flex h-11 w-fit items-center gap-1.5 transition-colors duration-150"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('admin.backToSalons')}
      </Link>

      {/* ── cover ─────────────────────────────────────────────────────────
          Fixed heights rather than a single aspect ratio: 21/9 across a 1500px
          console is a 640px-tall banner that pushes every fact below the fold.
          A height still reserves the box, so there is no layout shift when the
          photo arrives — it just reserves a sensible one at every width. */}
      <div
        className="border-line relative h-44 w-full overflow-hidden rounded-[var(--radius-tile)] border sm:h-56 lg:h-64 xl:h-72"
        style={{ background: 'var(--gradient-brand)' }}
      >
        {salon.coverImageUrl ? (
          /*
           * `unoptimized`: an owner can paste any URL, and next/image's
           * optimiser refuses hosts outside `remotePatterns` — which would show
           * the admin a broken box precisely when they need to judge the photo.
           * The admin panel is behind a role gate and is not a hot path, so the
           * original file is the honest thing to render.
           */
          <Image
            src={salon.coverImageUrl}
            alt={t('admin.coverAlt', { name: salon.name })}
            fill
            unoptimized
            sizes="(min-width: 96rem) 76rem, (min-width: 64rem) 70vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="text-chalk/80 absolute inset-0 flex items-center justify-center gap-2 px-6 text-center">
            <ImageOff className="size-5 shrink-0" aria-hidden />
            <span className="t-meta">{t('admin.noCover')}</span>
          </div>
        )}
      </div>

      {/* ── identity + decision ─────────────────────────────────────────────
          On a wide console the identity and the decision stop stacking: what
          the shop is, and what you are going to do about it, belong side by
          side rather than one scroll apart. */}
      <div className="bento sheen flex flex-col gap-5 p-5 lg:p-6 xl:flex-row xl:items-start xl:gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="t-display text-ink min-w-0 break-words">{salon.name}</h1>
            <SalonStatusPill
              status={salon.status}
              label={t(STATUS_LABEL_KEY[salon.status])}
            />
          </div>

          {place ? <p className="t-body text-slate">{place}</p> : null}
          <p className="t-meta text-slate max-w-[62ch] text-pretty">
            {t(STATUS_NOTE_KEY[salon.status])}
          </p>

          <p className="t-meta text-slate mt-2">
            {t('admin.createdAt', { date: fmt(salon.createdAt) })} ·{' '}
            {t('admin.updatedAt', { date: fmt(salon.updatedAt) })}
          </p>
        </div>

        <div className="border-line flex shrink-0 flex-col gap-3 border-t pt-4 xl:w-80 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
          <h2 className="t-print text-slate">{t('admin.decisionHead')}</h2>
          <SalonDecisionBar
            salonId={salon.id}
            salonName={salon.name}
            status={salon.status}
          />
        </div>
      </div>

      {/* ── the shop ──────────────────────────────────────────────────────
          Two equal columns from `lg`, then the 7/5 split from `xl` where the
          map finally has enough width to be a map rather than a thumbnail. */}
      <h2 className="sr-only">{t('polish.detailShop')}</h2>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12 xl:gap-5">
        <div className="flex flex-col gap-4 xl:col-span-7 xl:gap-5">
          <ServicesPanel
            services={menu satisfies AdminService[]}
            hiddenCount={hiddenCount[0]?.n ?? 0}
          />
          <ChairsPanel chairs={chairs} />
          <HoursPanel hours={hours} todayWeekday={todayWeekday} />
        </div>

        <div className="flex flex-col gap-4 xl:col-span-5 xl:gap-5">
          <ContactPanel
            ownerName={row.ownerName}
            ownerEmail={row.ownerEmail}
            ownerPhone={row.ownerPhone}
            shopPhone={salon.phone}
            address={
              [salon.addressLine, salon.area, salon.city].filter(Boolean).join(', ') || null
            }
            about={salon.about}
          />

          <Tile title={t('admin.locationHead')}>
            {salon.lat !== null && salon.lng !== null ? (
              // ⚠ GEO: `lat` first here because this is a display prop pair, not
              // ST_MakePoint. Leaflet takes [lat, lng]; PostGIS takes (lng, lat).
              <AdminSalonMap
                id={salon.id}
                slug={salon.slug}
                name={salon.name}
                area={salon.area}
                city={salon.city}
                coverImageUrl={salon.coverImageUrl}
                phone={salon.phone}
                lat={salon.lat}
                lng={salon.lng}
                live={live}
              />
            ) : (
              <p className="t-body text-signal-ink">{t('admin.noPin')}</p>
            )}
          </Tile>

          <ChecklistPanel checks={publish.checks} />
          <RulesPanel
            autoConfirm={salon.autoConfirm}
            acceptsWalkins={salon.acceptsWalkins}
            isOpenNow={salon.isOpenNow}
            slotStepMin={salon.slotStepMin}
            bufferMin={salon.bufferMin}
            minLeadMin={salon.minLeadMin}
          />
          <HistoryPanel
            entries={history.map((entry) => ({ ...entry, when: fmt(entry.at) }))}
          />
        </div>
      </div>
    </PageTransition>
  )
}

/* ── not found ──────────────────────────────────────────────────────────── */

/**
 * Deliberately not `notFound()`. The admin arrived from a list they were just
 * looking at, and a full-page 404 loses the panel chrome and the way back. A
 * salon that vanished between the render and the click is ordinary traffic
 * here, so it gets an ordinary empty state.
 */
async function NotHere() {
  const t = await getT()
  return (
    <div className="bento p-6">
      <EmptyState
        title={t('admin.salonNotFound')}
        body={t('admin.salonNotFoundBody')}
        action={
          <Button variant="secondary" render={<Link href="/admin/salons" />}>
            {t('admin.backToSalons')}
          </Button>
        }
      />
    </div>
  )
}

/* ── data ───────────────────────────────────────────────────────────────── */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A `uuid` column throws `22P02` on a non-uuid string; catch it before the DB does. */
function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}

/**
 * There is no audit table, so "history" is read back from the notices this
 * salon's moderation already sent to its owner. That is a real record — every
 * move in `lib/actions/admin.ts` writes one, with its reason — and it needed no
 * schema change to surface.
 *
 * TODO(phase-5): a proper `salon_status_events` table would also record WHICH
 * admin decided, which this cannot: the notification is addressed to the owner
 * and carries no actor. Adding it is a migration, so it is not done here.
 */
async function loadHistory(
  salonId: string,
  ownerId: string,
): Promise<Array<Omit<HistoryEntry, 'when'> & { at: Date }>> {
  const rows = await db
    .select({
      id: notifications.id,
      title: notifications.title,
      body: notifications.body,
      at: notifications.createdAt,
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, ownerId),
        sql`${notifications.type} like 'salon.%'`,
        sql`${notifications.data}->>'salonId' = ${salonId}`,
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(HISTORY_LIMIT)

  return rows
}

/**
 * The live number, computed by the same engine the customer's wait board uses,
 * so the marker on the admin map says exactly what the marker on /home would.
 *
 * ⚠ `getLiveStatus` never calls `new Date()` — `now` is handed in, which is the
 * whole reason the engine is testable (CLAUDE.md rule 3).
 */
async function loadLive(
  salonId: string,
  chairs: { id: string; name: string; isActive: boolean }[],
  hours: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[],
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
