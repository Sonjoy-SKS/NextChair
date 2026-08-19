'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  Ban,
  CalendarClock,
  CircleDot,
  Clock,
  Moon,
  PenLine,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { SalonStatus } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * The half of this screen that makes `/profile` feel like it knows who opened it.
 *
 * `/profile` is ONE route for all three roles and stays that way — the branch
 * is a band, not a fork. Before this, an owner and an admin landed on a screen
 * that was 95% a customer's with one extra grey link row near the bottom.
 *
 * The owner's band is a `SerialTicket variant="board"` on purpose: that dark,
 * torn-off ticket is the surface their own dashboard is built from, so their
 * account screen greets them in the material they already work in. The admin's
 * band is the ink gradient without the perforation — an admin does not own a
 * chair, so they do not get the ticket.
 *
 * Both bands are read-only. Every number is a count of rows that exist, and
 * every button is a link — nothing here mutates, so there is no action to
 * guard. The routes themselves are guarded on arrival.
 */

/* ═══════════════════════════════════════════════════════════════════════
   Owner
   ═══════════════════════════════════════════════════════════════════════ */

export type OwnerContext = {
  /** The shop's own name. Never translated. */
  salonName: string
  /** The area a customer would recognise, e.g. `Mirpur`. May be blank. */
  salonArea: string | null
  status: SalonStatus
  /** The owner's manual master switch. Nothing is live without it. */
  isOpenNow: boolean
  /** Bookings and walk-ins on the salon-local board today, cancellations excluded. */
  todayCount: number
}

export type OwnerBandProps = {
  /** `null` = an owner account with no shop yet. Sent to onboarding, warmly. */
  salon: OwnerContext | null
  className?: string
}

export function OwnerBand({ salon, className }: OwnerBandProps) {
  const { t, n } = useLocale()

  if (!salon) {
    return (
      <SerialTicket
        variant="board"
        as="article"
        className={cn('rise sheen flex flex-col gap-4', className)}
      >
        <Header eyebrow={t('profile.ownerBand')} title={t('profile.ownerNoSalon')} />
        <p className="t-body text-chalk/80">{t('profile.ownerNoSalonLead')}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            render={<Link href="/dashboard/onboarding">{t('profile.ownerSetUp')}</Link>}
          />
        </div>
      </SerialTicket>
    )
  }

  const today =
    salon.todayCount === 0
      ? t('profile.ownerTodayNone')
      : salon.todayCount === 1
        ? t('profile.ownerTodayOne')
        : t('profile.ownerTodayMany', { n: n(salon.todayCount) })

  return (
    <SerialTicket
      variant="board"
      as="article"
      className={cn('rise sheen flex flex-col gap-4', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Header
          eyebrow={t('profile.ownerBand')}
          title={salon.salonName}
          note={salon.salonArea}
        />
        <StatusChip status={salon.status} isOpenNow={salon.isOpenNow} />
      </div>

      <p className="t-body text-chalk/80 flex items-center gap-2">
        <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
        {today}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button render={<Link href="/dashboard/today">{t('profile.ownerOpenBoard')}</Link>} />
        <Button
          variant="secondary"
          render={<Link href="/dashboard/settings">{t('profile.ownerSalonSettings')}</Link>}
        />
      </div>
    </SerialTicket>
  )
}

/**
 * Status is never colour alone (v2 §0.3): every chip below carries a fill, a
 * label and its own icon shape, so it survives a cracked screen in daylight.
 *
 * `isOpenNow` only means anything once the salon is `active` — a draft shop
 * with the switch flipped on is still not on anybody's board, and saying "Open
 * now" there would be a lie.
 */
function StatusChip({ status, isOpenNow }: { status: SalonStatus; isOpenNow: boolean }) {
  const { t } = useLocale()

  const chip: { key: MessageKey; icon: ReactNode; tint: string } =
    status === 'suspended'
      ? {
          key: 'profile.ownerSuspended',
          icon: <Ban aria-hidden="true" />,
          tint: 'bg-signal-soft text-signal-ink',
        }
      : status === 'pending'
        ? {
            key: 'profile.ownerPending',
            icon: <Clock aria-hidden="true" />,
            tint: 'bg-amber-soft text-amber-ink',
          }
        : status === 'draft'
          ? {
              key: 'profile.ownerDraft',
              icon: <PenLine aria-hidden="true" />,
              tint: 'bg-mirror text-ink',
            }
          : isOpenNow
            ? {
                key: 'profile.ownerOpen',
                icon: <CircleDot aria-hidden="true" />,
                tint: 'bg-enamel text-chalk',
              }
            : {
                key: 'profile.ownerClosed',
                icon: <Moon aria-hidden="true" />,
                tint: 'bg-mirror text-ink',
              }

  return (
    <span
      className={cn(
        't-print rounded-pill inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 [&_svg]:size-3.5',
        chip.tint,
      )}
    >
      {chip.icon}
      {t(chip.key)}
    </span>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Admin
   ═══════════════════════════════════════════════════════════════════════ */

export type AdminContext = {
  liveSalons: number
  pendingSalons: number
  people: number
}

export type AdminBandProps = {
  counts: AdminContext
  className?: string
}

export function AdminBand({ counts, className }: AdminBandProps) {
  const { t, n } = useLocale()

  const stats: Array<{ key: MessageKey; value: number; icon: ReactNode }> = [
    {
      key: 'profile.adminStatLive',
      value: counts.liveSalons,
      icon: <Store aria-hidden="true" />,
    },
    {
      key: 'profile.adminStatWaiting',
      value: counts.pendingSalons,
      icon: <Clock aria-hidden="true" />,
    },
    {
      key: 'profile.adminStatPeople',
      value: counts.people,
      icon: <Users aria-hidden="true" />,
    },
  ]

  return (
    <section
      className={cn(
        'rise sheen relative flex flex-col gap-4 overflow-hidden rounded-[var(--radius-tile)] p-5',
        className,
      )}
      style={{ background: 'var(--gradient-ink)' }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="bg-chalk/10 text-enamel-lift grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        >
          <ShieldCheck />
        </span>
        <div className="min-w-0">
          <p className="t-print text-chalk/60">{t('profile.adminBand')}</p>
          <h2 className="t-h1 text-chalk">{t('profile.adminBandTitle')}</h2>
          <p className="t-meta text-chalk/70 pt-1">{t('profile.adminBandLead')}</p>
        </div>
      </div>

      {/* One per row at 390px — three columns there would truncate
          "Waiting for review" to "Waitin…", and a stat nobody can read is not
          a stat. They become a row of three from `sm`, where the words fit. */}
      <dl className="grid gap-2 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="glass-dark rounded-card flex min-h-14 items-center justify-between gap-3 p-3 sm:min-h-0 sm:flex-col sm:items-start sm:gap-1.5"
          >
            <dt className="text-chalk/60 flex min-w-0 items-center gap-1.5 [&_svg]:size-3.5 [&_svg]:shrink-0">
              {stat.icon}
              <span className="t-print truncate">{t(stat.key)}</span>
            </dt>
            <dd className="t-num text-chalk shrink-0 text-xl leading-none">
              {n(stat.value)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button render={<Link href="/admin/salons">{t('profile.adminGoSalons')}</Link>} />
        <Button
          variant="secondary"
          render={<Link href="/admin/users">{t('profile.adminGoUsers')}</Link>}
        />
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Shared
   ═══════════════════════════════════════════════════════════════════════ */

function Header({
  eyebrow,
  title,
  note,
}: {
  eyebrow: string
  title: string
  note?: string | null
}) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <span
        aria-hidden="true"
        className="bg-chalk/10 text-enamel-lift grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
      >
        <Store />
      </span>
      <div className="min-w-0">
        <p className="t-print text-chalk/60">{eyebrow}</p>
        <h2 className="t-h1 text-chalk truncate">{title}</h2>
        {note ? <p className="t-meta text-chalk/70 truncate">{note}</p> : null}
      </div>
    </div>
  )
}
