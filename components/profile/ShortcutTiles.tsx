'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowUpRight, Bell, CalendarCheck, Compass } from 'lucide-react'
import { LiftCard, Stagger, StaggerItem } from '@/components/motion'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'

/**
 * The two places somebody leaves this screen for.
 *
 * These used to be a divided list of grey rows, which is the shape a settings
 * console uses for things you toggle — not for places you go. Tiles with a
 * little colour and a press response read as doors instead of switches, and
 * they are the same two destinations as before, so nothing was dropped.
 *
 * The role-specific destinations deliberately do NOT live here. An owner's
 * dashboard and an admin's queue are the whole point of those accounts, so
 * they sit in the band at the top of the screen with the salon named and the
 * board counted — not as a third row in a generic list.
 */

type Shortcut = {
  href: string
  icon: ReactNode
  label: MessageKey
  hint: MessageKey
}

const SHORTCUTS: Shortcut[] = [
  {
    href: '/bookings',
    icon: <CalendarCheck aria-hidden="true" />,
    label: 'profile.myBookings',
    hint: 'profile.myBookingsHint',
  },
  {
    href: '/notifications',
    icon: <Bell aria-hidden="true" />,
    label: 'notif.title',
    hint: 'profile.alertsHint',
  },
]

export function ShortcutTiles({ stagger }: { stagger?: string }) {
  const t = useT()

  return (
    <nav
      aria-label={t('profile.shortcutsV2')}
      className="rise"
      style={stagger ? ({ '--stagger': stagger } as React.CSSProperties) : undefined}
    >
      <div className="flex items-center gap-2 pb-3">
        <Compass aria-hidden="true" className="text-slate size-4" />
        <h2 className="t-print text-slate">{t('profile.shortcutsV2')}</h2>
      </div>

      <Stagger as="ul" className="grid grid-cols-2 gap-3" step={0.05}>
        {SHORTCUTS.map((shortcut) => (
          <StaggerItem key={shortcut.href} as="li">
            <LiftCard className="h-full">
              <Link
                href={shortcut.href}
                className="bento group focus-visible:outline-enamel flex h-full min-h-28 flex-col justify-between gap-3 p-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-enamel-ink bg-enamel-soft grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-4">
                    {shortcut.icon}
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="text-slate-soft group-hover:text-slate size-4 shrink-0 transition-colors"
                  />
                </span>
                <span className="min-w-0">
                  <span className="t-body text-ink block font-medium">
                    {t(shortcut.label)}
                  </span>
                  <span className="t-meta text-slate block pt-0.5">{t(shortcut.hint)}</span>
                </span>
              </Link>
            </LiftCard>
          </StaggerItem>
        ))}
      </Stagger>
    </nav>
  )
}

export default ShortcutTiles
