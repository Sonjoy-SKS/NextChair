'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  CalendarDays,
  Clock,
  ExternalLink,
  LayoutGrid,
  Scissors,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * The owner's product nav, in two forms that share one list of destinations.
 *
 *   `OwnerTabBar`  — phone and tablet. A floating glass bar, `lg:hidden`.
 *   `OwnerSidebar` — laptop and wall tablet. A persistent left rail, `lg` and up.
 *
 * An owner dashboard is used on a wall-mounted tablet and a laptop as much as on
 * a phone, and a bottom tab bar on a 27" screen wastes the entire left third of
 * it while burying the master open/closed switch off the top of a scrolled page.
 * The sidebar keeps `OpenSwitch` pinned in the footer where it is visible on
 * every screen without scrolling — nothing a customer sees is live without it.
 *
 * Owner tap targets are 56px, not 44px: this gets used standing up, one-handed,
 * sometimes with wet hands (design-system §8). The active destination is never
 * colour alone — it carries a filled surface, a shape cue and `aria-current`, so
 * it survives a cracked screen in direct sunlight (v2 §0.3).
 *
 * ⚠ The tab bar follows the SCREEN's ground. `/dashboard/today` is a dark board,
 * and a white nav under it would put a light band across the bottom of the one
 * screen §5.5 insists is dark end to end. The sidebar is always light: it sits
 * beside the board, not inside it, so it reads as chrome rather than as part of
 * the board.
 */

type Destination = { href: string; icon: LucideIcon; key: MessageKey }

const TABS: readonly Destination[] = [
  { href: '/dashboard/today', icon: LayoutGrid, key: 'owner.today' },
  { href: '/dashboard/calendar', icon: CalendarDays, key: 'owner.calendar' },
  { href: '/dashboard/services', icon: Scissors, key: 'owner.services' },
  { href: '/dashboard/staff', icon: Users, key: 'owner.staff' },
  { href: '/dashboard/hours', icon: Clock, key: 'owner.hours' },
  { href: '/dashboard/settings', icon: Settings, key: 'owner.settings' },
] as const

/** `/dashboard/today` and `/dashboard/today/anything`, but never `/dashboard/todayish`. */
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

/* ── phone / tablet ─────────────────────────────────────────────────────── */

export function OwnerTabBar() {
  const t = useT()
  const pathname = usePathname()

  const dark = isActive(pathname, '/dashboard/today')

  return (
    <nav
      aria-label={t('owner.dashboard')}
      className={cn(
        'sticky bottom-0 z-30 pb-[env(safe-area-inset-bottom)] lg:hidden',
        dark ? 'glass-dark' : 'glass',
      )}
    >
      <div className={cn(dark && 'sheen')}>
        <ul className="no-scrollbar mx-auto flex w-full max-w-3xl overflow-x-auto px-1.5 py-1.5">
          {TABS.map(({ href, icon: Icon, key }) => {
            const active = isActive(pathname, href)
            return (
              <li key={href} className="min-w-0 flex-1">
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-card relative flex h-14 min-w-14 flex-col items-center justify-center gap-1 px-2 transition-colors duration-150',
                    active
                      ? dark
                        ? 'bg-chalk/10 text-enamel-lift'
                        : 'bg-enamel-soft text-enamel-ink'
                      : dark
                        ? 'text-slate-soft hover:text-chalk'
                        : 'text-slate hover:text-ink',
                  )}
                >
                  {/* The shape cue. Colour is never the only signal. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'rounded-pill absolute top-0 h-0.5 w-7 transition-opacity duration-150',
                      active
                        ? dark
                          ? 'bg-enamel-lift opacity-100'
                          : 'bg-enamel opacity-100'
                        : 'opacity-0',
                    )}
                  />
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="t-print truncate">{t(key)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}

/* ── laptop / wall tablet ───────────────────────────────────────────────── */

export type OwnerSidebarProps = {
  salonId: string
  salonName: string
  /** Public page slug. The owner's most common sanity check is "how do I look?". */
  salonSlug: string
  isOpenNow: boolean
}

export function OwnerSidebar({
  salonId,
  salonName,
  salonSlug,
  isOpenNow,
}: OwnerSidebarProps) {
  const t = useT()
  const pathname = usePathname()

  return (
    <aside
      className={cn(
        'border-line bg-chalk hidden w-64 shrink-0 border-r',
        // `self-start` + a fixed height is what lets a flex child stick: a
        // stretched item is already as tall as the row and has nowhere to travel.
        'lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:self-start',
      )}
    >
      <div className="border-line flex flex-col gap-0.5 border-b px-5 py-4">
        <span className="t-print text-slate">{t('owner.dashboard')}</span>
        <span className="t-h2 text-ink truncate" title={salonName}>
          {salonName}
        </span>
      </div>

      <nav aria-label={t('owner.navAria')} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <ul className="flex flex-col gap-1">
          {TABS.map(({ href, icon: Icon, key }) => {
            const active = isActive(pathname, href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-card relative flex h-14 items-center gap-3 pr-3 pl-4 transition-colors duration-150',
                    active
                      ? 'bg-enamel-soft text-enamel-ink'
                      : 'text-slate hover:bg-mirror hover:text-ink',
                  )}
                >
                  {/* Shape cue, not colour alone: a filled rule down the edge. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'rounded-pill absolute top-2 bottom-2 left-0 w-1 transition-opacity duration-150',
                      active ? 'bg-enamel opacity-100' : 'opacity-0',
                    )}
                  />
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="t-body truncate font-medium">{t(key)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Pinned. The master switch has to be reachable from every screen without
          scrolling — that is the whole reason this rail exists. */}
      <div className="border-line flex flex-col gap-1 border-t px-3 py-3">
        <div className="bg-mirror rounded-card px-3">
          <OpenSwitch
            salonId={salonId}
            isOpenNow={isOpenNow}
            className="w-full justify-between"
          />
        </div>

        <Link
          href={`/salon/${salonSlug}`}
          target="_blank"
          rel="noreferrer"
          className="text-slate hover:bg-mirror hover:text-ink rounded-card flex h-14 items-center gap-2 px-3 transition-colors duration-150"
        >
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          <span className="t-meta truncate">{t('owner.publicPage')}</span>
        </Link>
      </div>
    </aside>
  )
}
