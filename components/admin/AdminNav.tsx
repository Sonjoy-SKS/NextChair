'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Store, UserRound, Users } from 'lucide-react'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * The panel has two destinations and it should look like it has two, not like a
 * screen somebody forgot to give navigation to.
 *
 * Admin is the one desktop-first surface in this product — moderation happens
 * sitting down, on a wide screen, with two tabs open. So the rail is the real
 * navigation and the bottom bar is the 360px fallback, which is the opposite of
 * how the customer and owner shells are built.
 *
 * The rail carries the queue depth on the Salons link. It is the one number
 * that decides whether an admin opens this panel at all, so it belongs in the
 * navigation rather than three scrolls down a page — and it is the same COUNT
 * the queue itself runs, so the two can never disagree.
 */

const LINKS: ReadonlyArray<{ href: string; icon: typeof Store; key: MessageKey }> = [
  { href: '/admin/salons', icon: Store, key: 'admin.navSalons' },
  { href: '/admin/users', icon: Users, key: 'admin.navUsers' },
]

function useActive(): (href: string) => boolean {
  const pathname = usePathname()
  return (href) => pathname === href || pathname.startsWith(`${href}/`)
}

export type AdminSidebarProps = {
  className?: string
  /** Already-known session facts. Never used for authorisation. */
  adminName?: string
  adminEmail?: string
  /** Salons waiting for a decision, or `null` when the count could not be read. */
  pendingCount?: number | null
}

/** Desktop: a sticky rail beside the content, and the panel's real navigation. */
export function AdminSidebar({
  className,
  adminName,
  adminEmail,
  pendingCount = null,
}: AdminSidebarProps) {
  const t = useT()
  const isActive = useActive()

  return (
    <div
      className={cn(
        // `top-20` clears the 64px sticky header plus the 16px it breathes.
        'sticky top-20 w-60 shrink-0 flex-col gap-4 self-start',
        className,
      )}
    >
      <nav aria-label={t('profile.adminPanel')} className="bento p-2">
        <p className="t-print text-slate px-3 pt-2 pb-1.5">{t('polish.adminSection')}</p>

        <ul className="flex flex-col gap-1">
          {LINKS.map(({ href, icon: Icon, key }) => {
            const active = isActive(href)
            const badge = href === '/admin/salons' ? pendingCount : null

            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    't-body relative flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] pr-3 pl-4 transition-colors duration-[var(--duration-fast)]',
                    // The active marker is a bar as well as a tint: on a washed
                    // out laptop screen the tint alone disappears.
                    'before:absolute before:top-1/2 before:left-0 before:h-6 before:w-[3px] before:-translate-y-1/2 before:rounded-pill before:transition-colors before:duration-[var(--duration-fast)]',
                    active
                      ? 'bg-enamel-soft text-enamel-ink before:bg-enamel font-medium'
                      : 'text-slate hover:bg-mirror hover:text-ink before:bg-transparent',
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{t(key)}</span>

                  {badge !== null && badge > 0 ? (
                    <span
                      title={t('polish.pendingBadge', { n: badge })}
                      className="t-num border-amber/40 bg-amber-soft text-amber-ink shrink-0 rounded-pill border px-2 py-0.5 text-xs"
                    >
                      {badge}
                      <span className="sr-only">
                        {' '}
                        {t('polish.pendingBadge', { n: badge })}
                      </span>
                    </span>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {adminEmail ? (
        <div className="bento flex flex-col gap-2 p-4">
          <p className="t-print text-slate">{t('polish.adminAccount')}</p>
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="bg-mirror-deep text-slate flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-field)]"
            >
              <UserRound className="size-4" />
            </span>
            <span className="flex min-w-0 flex-col">
              {adminName ? (
                <span className="t-meta text-ink truncate font-medium">{adminName}</span>
              ) : null}
              <span className="t-meta text-slate truncate">{adminEmail}</span>
            </span>
          </div>

          <Link
            href="/profile"
            className="t-meta text-slate hover:bg-mirror hover:text-ink inline-flex min-h-11 items-center rounded-[var(--radius-field)] px-2 transition-colors duration-[var(--duration-fast)]"
          >
            {t('profile.title')}
          </Link>
        </div>
      ) : null}
    </div>
  )
}

/** 360px: the same two destinations, thumb-reachable. */
export function AdminTabBar({
  className,
  pendingCount = null,
}: {
  className?: string
  pendingCount?: number | null
}) {
  const t = useT()
  const isActive = useActive()

  return (
    <nav
      aria-label={t('profile.adminPanel')}
      className={cn(
        'border-line bg-chalk sticky bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      <ul className="mx-auto flex w-full max-w-md">
        {LINKS.map(({ href, icon: Icon, key }) => {
          const active = isActive(href)
          const badge = href === '/admin/salons' ? pendingCount : null

          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-0.5 transition-colors duration-[var(--duration-fast)]',
                  active ? 'text-enamel-ink' : 'text-slate hover:text-ink',
                )}
              >
                <span className="relative">
                  <Icon className="size-5" aria-hidden />
                  {badge !== null && badge > 0 ? (
                    <span
                      aria-hidden
                      className="bg-amber ring-chalk absolute -top-0.5 -right-1.5 block size-2 rounded-pill ring-2"
                    />
                  ) : null}
                </span>
                <span className="t-print">{t(key)}</span>
                {badge !== null && badge > 0 ? (
                  <span className="sr-only">{t('polish.pendingBadge', { n: badge })}</span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
