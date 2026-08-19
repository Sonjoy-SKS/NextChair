'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, Scissors, Star } from 'lucide-react'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { NowServing } from '@/components/ticket/NowServing'
import { WaitBadge } from '@/components/ticket/WaitBadge'
import { useSalonLive } from './useSalonLive'
import type { LiveStatus } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { formatWallClock } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * The top of the salon page (design-system §5.2, surface treatment from v2).
 *
 * The cover is the ONE place `priority` belongs — it is the LCP element on this
 * route and nowhere else in the app gets it (§8). It sits on a brand-gradient
 * plate under a bottom scrim: the plate means a slow image never flashes white,
 * and the scrim means the back button stays legible over a bright salon
 * interior, which is what most salon interiors are (v2 §6).
 *
 * On a phone the cover bleeds out of the page gutter; from `lg` the page is a
 * two-column layout and the cover becomes a contained tile, because a banner
 * that bleeds 32px into a 1400px lane just looks broken.
 *
 * Live numbers poll every 20 s and update in place: no spinner on refresh, and
 * `NowServing` flips when the shop taps Done. The poll is shared with the
 * desktop booking panel through `useSalonLive`.
 */

export type SalonHeaderProps = {
  salonId: string
  name: string
  area: string | null
  coverImageUrl: string | null
  /** Today's closing time as a wall clock, `HH:MM[:SS]`. null when shut today. */
  closesAtToday: string | null
  ratingAvg: number | null
  ratingCount: number
  initialLive: LiveStatus
  /**
   * Applied to the now-serving strip. The desktop layout passes `lg:hidden`,
   * because the sticky panel carries its own `NowServing` — and two of them
   * would mean two `aria-live` regions announcing the same serial twice.
   */
  nowServingClassName?: string
}

export function SalonHeader({
  salonId,
  name,
  area,
  coverImageUrl,
  closesAtToday,
  ratingAvg,
  ratingCount,
  initialLive,
  nowServingClassName,
}: SalonHeaderProps) {
  const { t, n, locale } = useLocale()

  const live = useSalonLive(salonId, initialLive)
  const rating = ratingCount > 0 ? ratingAvg : null

  return (
    <header className="flex flex-col gap-4">
      {/* ── cover ─────────────────────────────────────────────────────────── */}
      <div
        className="rounded-b-tile relative -mx-3 aspect-video overflow-hidden lg:rounded-tile lg:mx-0 lg:aspect-[21/9]"
        style={{ background: 'var(--gradient-brand)' }}
      >
        {coverImageUrl ? (
          <Image
            src={coverImageUrl}
            alt={t('home.coverAlt', { salon: name })}
            fill
            priority
            sizes="(min-width: 1280px) 48rem, (min-width: 1024px) 40rem, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="text-chalk/70 flex h-full items-center justify-center" aria-hidden>
            <Scissors className="size-10" />
          </div>
        )}

        {/* The scrim. Built from the `ink` token at two alphas — paint-once, no
            transform, and the only reason a control over a photograph reads. */}
        <div
          aria-hidden
          className="from-ink/30 to-ink/45 pointer-events-none absolute inset-0 bg-linear-to-b via-transparent"
        />

        <Link
          href="/home"
          aria-label={t('salon.backToBoard')}
          className="glass text-ink absolute top-3 left-3 inline-flex size-11 items-center justify-center rounded-pill"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>

        {rating !== null ? (
          <span className="glass text-ink rounded-pill t-meta absolute right-3 bottom-3 inline-flex items-center gap-1.5 px-3 py-1.5">
            <Star className="text-amber size-4 fill-current" aria-hidden />
            <span className="t-num">{n(rating.toFixed(1))}</span>
            <span className="text-slate">{t('salon.reviewCount', { n: n(ratingCount) })}</span>
          </span>
        ) : null}
      </div>

      {/* ── name, state, hours ────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        {/* Arbitrary shop text at `.t-h1`: one unbroken word would otherwise
            run off a 360px screen. */}
        <h1 className="t-h1 text-ink break-words">{name}</h1>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <WaitBadge status={live} />
          {area ? <span className="t-meta text-slate">{area}</span> : null}
        </div>

        <p className="t-meta text-slate">
          {closesAtToday
            ? t('status.openTill', { time: formatWallClock(closesAtToday, locale) })
            : t('salon.closedToday')}
        </p>

        {rating === null ? (
          <p className="t-meta text-slate">{t('salon.ratingNone')}</p>
        ) : null}
      </div>

      {/* ── now serving ───────────────────────────────────────────────────── */}
      <section aria-label={t('ticket.nowServing')} className={cn(nowServingClassName)}>
        <SerialTicket variant="stub" className="flex flex-wrap items-center justify-between gap-3">
          <NowServing serial={live.nowServingSerial} />
          <span className="t-meta text-slate" data-live>
            {live.queueLength > 0
              ? t('status.waiting', { n: n(live.queueLength) })
              : t('status.noneWaiting')}
          </span>
        </SerialTicket>
      </section>
    </header>
  )
}

export default SalonHeader
