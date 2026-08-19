'use client'

import Link from 'next/link'
import { ArrowUpRight, ShieldCheck, Store, UserRound } from 'lucide-react'
import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { Role } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * The hello.
 *
 * The old screen opened with the word "Profile" and a plate labelled Name /
 * Email / Phone — correct, and completely impersonal. This says the person's
 * name out loud, at the time of day they are actually reading it, and follows
 * it with ONE line that is true about them: how long they have been here and
 * what they have done with it. Nothing on this card is invented — the tenure is
 * `user.createdAt`, the visit count is the same aggregate the tiles below use,
 * and the salon name is the owner's own row.
 *
 * `.glass` rather than `.bento` because it can be: the customer layout paints a
 * fixed `.mesh` bloom across the top 320px of every page, and this card sits
 * inside it (design-system v2 §2 — glass only works over something structured).
 * `.glass` already carries `--shadow-inset`, so it must NOT also take `.sheen`.
 *
 * The greeting bucket is decided on the SERVER from `Asia/Dhaka`, not from the
 * reader's clock: a phone left on the wrong timezone would otherwise say "Good
 * morning" at dinner, and a client-side check would flip the wording one frame
 * after hydration.
 */

export type ProfileGreeting = 'morning' | 'afternoon' | 'evening' | 'night'

const GREETING_KEY = {
  morning: 'profile.greetMorning',
  afternoon: 'profile.greetAfternoon',
  evening: 'profile.greetEvening',
  night: 'profile.greetNight',
} as const satisfies Record<ProfileGreeting, MessageKey>

const ROLE_KEY = {
  customer: 'profile.roleCustomer',
  owner: 'profile.roleOwner',
  admin: 'profile.roleAdmin',
} as const satisfies Record<Role, MessageKey>

const ROLE_ICON = {
  customer: UserRound,
  owner: Store,
  admin: ShieldCheck,
} as const satisfies Record<Role, typeof UserRound>

export type ProfileHeroProps = {
  name: string
  role: Role
  greeting: ProfileGreeting
  /** Formatted on the server, in the reader's locale and numerals. */
  memberSince: string
  /** Completed visits. Drives which "one true line" is shown. */
  visits: number
  /** Live bookings — the only thing on this card worth tapping. */
  upcoming: number
  /** The owner's own shop, by name. Never translated. */
  salonName: string | null
  className?: string
}

export function ProfileHero({
  name,
  role,
  greeting,
  memberSince,
  visits,
  upcoming,
  salonName,
  className,
}: ProfileHeroProps) {
  const { t, n } = useLocale()
  const RoleIcon = ROLE_ICON[role]

  return (
    <section
      className={cn(
        'glass rise relative overflow-hidden rounded-[var(--radius-tile)] p-5 sm:p-7',
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="text-chalk grid size-14 shrink-0 place-items-center rounded-full sm:size-16"
          style={{ background: 'var(--gradient-brand)' }}
        >
          <span className="t-num text-lg sm:text-xl">{initialsOf(name)}</span>
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {/* `.t-gradient` is reserved for hero words (v2 §4). The greeting
              is the one hero word this screen has, and giving it the brand
              gradient is what makes the top of the page outrank the machinery
              at the bottom. `.t-display` is 28px or more and bold, so 3:1 is
              the bar it has to clear rather than 4.5:1 — and globals.css ships
              a flat `enamel-ink` fallback for engines that ignore
              `background-clip: text`. */}
          <h1 className="t-display t-gradient">
            {t(GREETING_KEY[greeting], { name: firstNameOf(name) })}
          </h1>
          <p className="t-lead text-slate">
            {trueLine({ role, visits, memberSince, salonName, t, n })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-4">
        <span className="t-print rounded-pill bg-enamel-soft text-enamel-ink inline-flex items-center gap-1.5 px-3 py-1.5">
          <RoleIcon aria-hidden="true" className="size-3.5" />
          {t(ROLE_KEY[role])}
        </span>

        {/* The one thing here worth tapping, and only when it is true. */}
        {upcoming > 0 ? (
          <Link
            href="/bookings"
            className="t-meta rounded-pill bg-chalk text-ink border-line hover:border-slate-soft hover:bg-mirror focus-visible:outline-enamel inline-flex min-h-11 items-center gap-1.5 border px-3 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {upcoming === 1
              ? t('profile.heroUpcomingOne')
              : t('profile.heroUpcomingMany', { n: n(upcoming) })}
            <ArrowUpRight aria-hidden="true" className="text-slate size-3.5" />
          </Link>
        ) : null}
      </div>
    </section>
  )
}

/**
 * One line, and it has to be TRUE.
 *
 * Each role gets the fact that actually describes them: an owner is running a
 * named shop, an admin is minding the whole board, and a customer is either
 * brand new or has a number of visits behind them. Nothing here is a
 * compliment the data does not support.
 */
function trueLine({
  role,
  visits,
  memberSince,
  salonName,
  t,
  n,
}: {
  role: Role
  visits: number
  memberSince: string
  salonName: string | null
  t: (key: MessageKey, params?: Record<string, string | number>) => string
  n: (value: number | string) => string
}): string {
  if (role === 'admin') return t('profile.heroAdmin', { date: memberSince })

  if (role === 'owner') {
    return salonName
      ? t('profile.heroOwner', { salon: salonName, date: memberSince })
      : t('profile.heroOwnerNoSalon', { date: memberSince })
  }

  if (visits === 0) return t('profile.heroNew', { date: memberSince })
  if (visits === 1) return t('profile.heroVisitsOne', { date: memberSince })
  return t('profile.heroVisitsMany', { n: n(visits), date: memberSince })
}

/** The name people are called by. First word, because that is how it works here. */
export function firstNameOf(name: string): string {
  const trimmed = name.trim()
  const [first] = trimmed.split(/\s+/)
  return first || trimmed
}

/** Up to two initials, sliced only from the start of a word so a combining mark never leads. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return [...words[0]].slice(0, 2).join('').toUpperCase()
  return [...words[0]][0].toUpperCase() + [...words[words.length - 1]][0].toUpperCase()
}

export default ProfileHero
