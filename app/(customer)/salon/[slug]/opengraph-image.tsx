import { ImageResponse } from 'next/og'
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointments, salonHours, salons, staff } from '@/lib/db/schema'
import { getLiveStatus } from '@/lib/availability/live'
import type { AppointmentInput, LiveStatus } from '@/lib/availability/types'
import { APP_NAME } from '@/lib/constants'
import { createTranslator, DEFAULT_LOCALE, type Translator } from '@/lib/i18n'

/**
 * Per-salon share card (build order 4.6).
 *
 * What a shared NextChair link has to say in one glance: which shop, where, and
 * whether you can walk in. The wait state is the product, so it is on the card —
 * computed by `getLiveStatus`, the same function the board uses, because a share
 * card that disagrees with the app is worse than no card.
 *
 * ⚠ CRASH BUDGET IS ZERO. A social crawler that gets a 500 caches the failure,
 * so every step here is guarded and there is always a branded fallback:
 *   · a salon with no cover renders on the brand gradient
 *   · a cover that 404s, times out, redirects to HTML or is enormous is dropped
 *     rather than handed to satori, which would throw mid-render
 *   · any DB failure falls through to the plain card
 *
 * ⚠ COLOUR LITERALS ARE DELIBERATE HERE. Satori has no cascade and no CSS custom
 * properties, so `var(--color-enamel)` resolves to nothing and the text renders
 * invisible. These are the sRGB renderings of the `@theme` tokens and are the
 * only place in the customer surface that may hold literals. If globals.css
 * retunes the palette, retune these with it.
 */

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = APP_NAME

const INK = '#181B22'
const INK_DEEP = '#101319'
const CHALK = '#FFFFFF'
const MIST = '#C7CDD6'
const ENAMEL = '#12A48F'
const AMBER = '#F0B44A'
const SIGNAL = '#E0533F'
const VIOLET = '#6C4FDB'

const LIVE_WINDOW_H = 12
const SHORT_WAIT_MAX = 20

type Card = {
  name: string
  place: string | null
  cover: string | null
  live: LiveStatus | null
}

export default async function SalonOgImage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const card = await loadCard(slug)

  // Deliberately NOT `getT()`. A share card is one image behind one URL: every
  // person who sees the link must see the same picture, and a crawler sends no
  // locale cookie anyway. Reading cookies here would only make the route
  // per-viewer dynamic for no gain.
  const t = createTranslator(DEFAULT_LOCALE)
  const state = describe(card.live, t)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          position: 'relative',
          backgroundColor: INK,
          backgroundImage: `linear-gradient(135deg, ${ENAMEL} 0%, ${VIOLET} 100%)`,
          fontFamily: 'sans-serif',
        }}
      >
        {/* The cover, when we actually have the bytes. */}
        {card.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.cover}
            alt=""
            width={size.width}
            height={size.height}
            style={{ position: 'absolute', inset: 0, objectFit: 'cover' }}
          />
        ) : null}

        {/* The scrim. Without it, white type over a bright salon interior is
            unreadable — and most salon interiors are bright. */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `linear-gradient(180deg, rgba(16,19,25,0.35) 0%, rgba(16,19,25,0.80) 58%, ${INK_DEEP} 100%)`,
          }}
        />

        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
            padding: '0 72px 68px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: 999,
                backgroundColor: state.tone,
              }}
            />
            <div
              style={{
                color: CHALK,
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: 4,
                textTransform: 'uppercase',
              }}
            >
              {state.label}
            </div>
          </div>

          <div
            style={{
              color: CHALK,
              fontSize: card.name.length > 26 ? 76 : 96,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: -2,
              display: 'flex',
            }}
          >
            {card.name}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {card.place ? (
              <div style={{ color: MIST, fontSize: 34, display: 'flex' }}>{card.place}</div>
            ) : null}
            <div style={{ flex: 1 }} />
            <div
              style={{
                color: CHALK,
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: 1,
                display: 'flex',
              }}
            >
              {APP_NAME}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  )
}

/* ── the wait state, in the words the badge uses ──────────────────────────── */

function describe(live: LiveStatus | null, t: Translator): { label: string; tone: string } {
  if (live === null) return { label: t('app.name'), tone: ENAMEL }
  if (!live.isOpen) return { label: t('status.closed'), tone: MIST }
  if (live.confidence === 'stale') return { label: t('status.staleShort'), tone: MIST }
  if (live.freeChairs > 0) return { label: t('status.free'), tone: ENAMEL }
  return {
    label: t('status.wait', { n: live.waitMin }),
    tone: live.waitMin <= SHORT_WAIT_MAX ? AMBER : SIGNAL,
  }
}

/* ── data ─────────────────────────────────────────────────────────────────── */

async function loadCard(slug: string): Promise<Card> {
  try {
    const [salon] = await db
      .select({
        id: salons.id,
        name: salons.name,
        area: salons.area,
        city: salons.city,
        coverImageUrl: salons.coverImageUrl,
        status: salons.status,
        timezone: salons.timezone,
        isOpenNow: salons.isOpenNow,
        slotStepMin: salons.slotStepMin,
        bufferMin: salons.bufferMin,
        minLeadMin: salons.minLeadMin,
      })
      .from(salons)
      .where(eq(salons.slug, slug))
      .limit(1)

    if (!salon || salon.status !== 'active') {
      return { name: APP_NAME, place: null, cover: null, live: null }
    }

    const place = [salon.area, salon.city].filter(Boolean).join(' · ') || null
    const [cover, live] = await Promise.all([
      fetchCover(salon.coverImageUrl),
      liveFor(salon).catch(() => null),
    ])

    return { name: salon.name, place, cover, live }
  } catch (error) {
    console.error('[og:salon]', error)
    return { name: APP_NAME, place: null, cover: null, live: null }
  }
}

async function liveFor(salon: {
  id: string
  timezone: string
  isOpenNow: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}): Promise<LiveStatus> {
  const now = new Date()

  const [chairs, hours, occupying, activity] = await Promise.all([
    db
      .select({ id: staff.id, name: staff.name, isActive: staff.isActive })
      .from(staff)
      .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true))),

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
          eq(appointments.salonId, salon.id),
          inArray(appointments.status, ['pending', 'confirmed', 'in_progress']),
          gt(appointments.endsAt, new Date(now.getTime() - LIVE_WINDOW_H * 3_600_000)),
          lt(appointments.startsAt, new Date(now.getTime() + LIVE_WINDOW_H * 3_600_000)),
        ),
      ),

    db.execute<{ last_activity_at: string | null }>(sql`
      SELECT to_char(MAX(GREATEST(a.started_at, a.completed_at)) AT TIME ZONE 'UTC',
                     'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_activity_at
        FROM appointments a
       WHERE a.salon_id = ${salon.id}::uuid
    `),
  ])

  const appointmentInput: AppointmentInput[] = occupying.map((row) => ({
    ...row,
    expectedMin: Number(row.expectedMin),
  }))
  const lastSeen = activity.rows[0]?.last_activity_at ?? null

  return getLiveStatus({
    salon: {
      id: salon.id,
      timezone: salon.timezone,
      isOpenNow: salon.isOpenNow,
      slotStepMin: salon.slotStepMin,
      bufferMin: salon.bufferMin,
      minLeadMin: salon.minLeadMin,
    },
    staff: chairs,
    salonHours: hours,
    appointments: appointmentInput,
    lastActivityAt: lastSeen === null ? null : new Date(lastSeen),
    now,
  })
}

/** 4 MB of base64 is still cheaper than a 500 that a crawler caches. */
const MAX_COVER_BYTES = 4_000_000
const COVER_TIMEOUT_MS = 3_000

/**
 * Satori fetches `<img src>` itself and throws the whole render away if that
 * fetch fails. So the bytes are pulled here, where a failure is just `null`.
 */
async function fetchCover(url: string | null): Promise<string | null> {
  if (!url || !url.startsWith('https://')) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS)

  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) return null

    const type = response.headers.get('content-type') ?? ''
    if (!type.startsWith('image/')) return null

    const bytes = await response.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_COVER_BYTES) return null

    return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
