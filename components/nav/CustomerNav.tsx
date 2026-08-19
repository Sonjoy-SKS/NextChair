'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, CalendarCheck, MapPin, Scissors, User } from 'lucide-react'
import { LanguageToggle } from './LanguageToggle'
import type { MessageKey } from '@/lib/i18n'
import { useLocale } from '@/lib/i18n/client'
import { APP_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'

/**
 * The customer shell. TWO navigations, one per form factor, and never both at
 * once:
 *
 *   · below `lg` — sticky glass header + sticky glass tab bar, thumb-reachable.
 *     Both are `.glass` rather than flat chalk because they sit on top of
 *     scrolling ticket rows, which is the one place glass reads as glass
 *     (design-system v2 §2). `globals.css` ships the opaque `@supports`
 *     fallback for the low-end Android this product targets.
 *   · `lg` and up — a persistent left sidebar. A bottom tab bar on a 1920px
 *     monitor is a phone UI wearing a desk: the destinations end up 900px from
 *     the pointer and the content is stranded in a 672px lane. The sidebar puts
 *     the four destinations at rest, labelled, where a mouse already lives.
 *
 * The header and the tab bar are `lg:hidden`; the sidebar is `hidden lg:flex`.
 * Exactly one is ever in the accessibility tree, so a screen reader is not
 * offered the same four links twice.
 *
 * ⚠ The unread badge lives on a BELL, and `/notifications` is a destination in
 * its own right. It used to hang off the profile avatar with no route in the
 * bar, which made every deep link two taps: one to open the profile, one to
 * find the feed.
 */

/** Purely visual. The count is spoken by the enclosing link's `aria-label`. */
function UnreadPip({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden
      className={cn(
        'bg-signal text-chalk ring-chalk t-print absolute flex h-4 min-w-4 items-center justify-center rounded-pill px-1 ring-2',
        className,
      )}
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

export function CustomerHeader({ unreadCount = 0 }: { unreadCount?: number }) {
  const { t, n } = useLocale()

  const bellLabel =
    unreadCount > 0 ? t('nav.unread', { n: n(unreadCount) }) : t('notif.title')

  return (
    <header className="glass sticky top-0 z-30 lg:hidden">
      <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-2 px-3">
        <Link
          href="/home"
          className="rounded-field flex shrink-0 items-center gap-2"
          aria-label={APP_NAME}
        >
          <span
            aria-hidden
            className="text-chalk rounded-field grid size-8 place-items-center shadow-[var(--shadow-sm)]"
            style={{ background: 'var(--gradient-brand)' }}
          >
            <Scissors className="size-4" />
          </span>
          <span className="t-h2 text-ink tracking-tight">{APP_NAME}</span>
        </Link>

        <span className="flex-1" />

        <LanguageToggle />

        <Link
          href="/notifications"
          aria-label={bellLabel}
          className="text-slate hover:bg-ink/5 hover:text-ink relative inline-flex size-11 items-center justify-center rounded-pill transition-colors duration-150"
        >
          <Bell className="size-5" aria-hidden />
          <UnreadPip count={unreadCount} className="top-1.5 right-1.5" />
        </Link>

        <Link
          href="/profile"
          aria-label={t('profile.title')}
          className="text-slate hover:bg-ink/5 hover:text-ink inline-flex size-11 items-center justify-center rounded-pill transition-colors duration-150"
        >
          <User className="size-5" aria-hidden />
        </Link>
      </div>
    </header>
  )
}

const TABS: { href: string; icon: typeof MapPin; key: MessageKey; badge?: boolean }[] = [
  { href: '/home', icon: MapPin, key: 'nav.nearMe' },
  { href: '/bookings', icon: CalendarCheck, key: 'nav.bookings' },
  { href: '/notifications', icon: Bell, key: 'nav.alerts', badge: true },
  { href: '/profile', icon: User, key: 'nav.profile' },
]

/**
 * Four destinations, thumb-reachable. The wait board is still the default screen
 * — this app is a board first and a booking app second — but the alert feed is
 * now one tap from anywhere, because that is where every "your turn" deep link
 * and every booking-confirmed message lands.
 */
export function CustomerTabBar({ unreadCount = 0 }: { unreadCount?: number }) {
  const { t, n } = useLocale()
  const pathname = usePathname()

  return (
    <nav
      aria-label={APP_NAME}
      className="glass sticky bottom-0 z-30 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex w-full max-w-2xl">
        {TABS.map(({ href, icon: Icon, key, badge }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
          const showPip = badge === true && unreadCount > 0

          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                aria-label={showPip ? t('nav.unread', { n: n(unreadCount) }) : undefined}
                className="flex h-14 flex-col items-center justify-center gap-0.5"
              >
                <span
                  className={cn(
                    'relative grid h-6 w-12 place-items-center rounded-pill transition-colors duration-150',
                    active ? 'bg-enamel-soft text-enamel-ink' : 'text-slate',
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {showPip ? <UnreadPip count={unreadCount} className="-top-1 right-1.5" /> : null}
                </span>
                <span className={cn('t-print', active ? 'text-enamel-ink' : 'text-slate')}>
                  {t(key)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   The desktop rail
   ──────────────────────────────────────────────────────────────────────── */

/** Two initials, sliced from word starts so a combining mark never leads. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return [...words[0]].slice(0, 2).join('').toUpperCase()
  return [...words[0]][0].toUpperCase() + [...words[words.length - 1]][0].toUpperCase()
}

/**
 * `lg` and up: the four destinations at rest, as full rows with labels.
 *
 * The rail is opaque `chalk` rather than `.glass` — glass only reads as glass
 * over something structured (v2 §2), and a full-height column next to a flat
 * page ground is exactly the "panel on a flat mirror" the design system rules
 * out. It is `sticky top-0 h-dvh` rather than `fixed`, so the content column
 * needs no matching padding and nothing can drift out of alignment.
 *
 * Active state is never colour alone: the row carries a filled tint, an enamel
 * rail at its left edge and `aria-current="page"`.
 */
export function CustomerSidebar({
  unreadCount = 0,
  userName,
}: {
  unreadCount?: number
  /** Null when signed out — the shell is public so `/salon/[slug]` can be indexed. */
  userName?: string | null
}) {
  const { t, n } = useLocale()
  const pathname = usePathname()

  return (
    /* A plain div, not an <aside>: the rail is navigation, and an `aside`
       would publish a second, competing landmark around the `nav` below. */
    <div className="border-line bg-chalk sticky top-0 z-30 hidden h-dvh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r px-4 py-5 lg:flex xl:w-68">
      <Link
        href="/home"
        className="rounded-field flex items-center gap-2.5 px-2"
        aria-label={APP_NAME}
      >
        <span
          aria-hidden
          className="text-chalk rounded-field grid size-9 shrink-0 place-items-center shadow-[var(--shadow-sm)]"
          style={{ background: 'var(--gradient-brand)' }}
        >
          <Scissors className="size-5" />
        </span>
        <span className="t-h2 text-ink truncate tracking-tight">{APP_NAME}</span>
      </Link>

      <nav aria-label={t('cust.menu')} className="min-w-0 flex-1">
        <ul className="flex flex-col gap-1">
          {TABS.map(({ href, icon: Icon, key, badge }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            const showPip = badge === true && unreadCount > 0

            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  aria-label={showPip ? t('nav.unread', { n: n(unreadCount) }) : undefined}
                  className={cn(
                    'rounded-card relative flex min-h-12 items-center gap-3 py-2 pr-3 pl-4 transition-colors duration-150',
                    active
                      ? 'bg-enamel-soft text-enamel-ink'
                      : 'text-slate hover:bg-mirror hover:text-ink',
                  )}
                >
                  {/* The shape cue that survives a colour-blind reader. */}
                  <span
                    aria-hidden
                    className={cn(
                      'bg-enamel absolute inset-y-2.5 left-1.5 w-1 rounded-pill transition-opacity duration-150',
                      active ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="t-body min-w-0 flex-1 truncate font-medium">{t(key)}</span>
                  {showPip ? (
                    <span
                      aria-hidden
                      className="bg-signal text-chalk t-print rounded-pill inline-flex h-5 min-w-5 shrink-0 items-center justify-center px-1.5"
                    >
                      {unreadCount > 9 ? '9+' : n(unreadCount)}
                    </span>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-line flex items-center gap-2 border-t pt-4">
        {/* No `aria-label`: the name and "Your account" below it already read
            as the link's name, and an override would hide whose account it is. */}
        <Link
          href="/profile"
          className="rounded-card hover:bg-mirror flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 transition-colors duration-150"
        >
          <span
            aria-hidden
            className="text-chalk t-num grid size-9 shrink-0 place-items-center rounded-pill text-sm"
            style={{ background: 'var(--gradient-brand)' }}
          >
            {initialsOf(userName ?? '')}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="t-meta text-ink truncate font-medium">
              {userName ?? t('profile.title')}
            </span>
            <span className="t-print text-slate truncate">{t('cust.account')}</span>
          </span>
        </Link>

        <LanguageToggle />
      </div>
    </div>
  )
}
