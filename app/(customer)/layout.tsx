import type { CSSProperties } from 'react'
import { and, eq, isNull } from 'drizzle-orm'
import { CustomerHeader, CustomerSidebar, CustomerTabBar } from '@/components/nav/CustomerNav'
import { getSessionUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'

/**
 * The customer shell.
 *
 * Two shapes, one tree, chosen by CSS rather than by JS so there is no
 * hydration fork and no flash of the wrong navigation:
 *
 *   · below `lg` — sticky glass header, single column capped at `max-w-2xl`,
 *     sticky bottom tab bar. Unchanged; this is the phone the product is for.
 *   · `lg` and up — a persistent left rail and a content lane that widens to
 *     `max-w-6xl` / `max-w-7xl` with real page padding. Raising the old
 *     `max-w-2xl` on its own would only have produced a 1400px-wide column of
 *     ticket rows, which is the same mistake with more whitespace; the screens
 *     themselves reflow into grids and two-pane layouts from here.
 *
 * `--cust-dock` is the one measurement the shell owns and the screens read: how
 * far a floating bar (the service total, the booking Continue) has to sit above
 * the bottom of the viewport to clear the tab bar. On a phone that is the tab
 * bar plus the home indicator; from `lg` there is no tab bar, so it collapses to
 * a plain gutter. Without it, every sticky bar on desktop floats 56px above
 * nothing.
 *
 * The unread count is read here so the bell, the tab pip and the sidebar badge
 * all carry the same number. A layout sits ABOVE its own `error.tsx`, so a
 * failed count must never throw — it degrades to zero and the shell still
 * renders.
 */
async function countUnread(userId: string): Promise<number> {
  try {
    const unread = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
      .limit(10)
    return unread.length
  } catch (error) {
    console.error('[customer-layout] unread count', error)
    return 0
  }
}

const DOCK: CSSProperties = {
  '--cust-dock': 'calc(3.5rem + env(safe-area-inset-bottom) + 0.5rem)',
} as CSSProperties

/**
 * ⚠ This layout does NOT require a session, and that is deliberate.
 *
 * `/salon/[slug]` and its booking flow are PUBLIC — `middleware.ts` leaves them
 * out of the protected list on purpose, `app/sitemap.ts` publishes every active
 * salon to search engines, and each one has an `opengraph-image` for sharing.
 * A `requireUser()` here overrode all three: a shared salon link redirected to
 * a login form, and Google indexed that form instead of the shop. It also made
 * `BookingFlow`'s entire "Log in to book" branch unreachable code.
 *
 * The screens that genuinely need a session guard themselves — `/home`,
 * `/bookings`, `/notifications`, `/profile` and `/serial/[id]` each open with
 * `requireUser()`. That is the arrangement CLAUDE.md rule 10 asks for anyway:
 * authorisation belongs to the thing being protected, not to a shell wrapped
 * around it.
 */
export default async function CustomerLayout({ children }: LayoutProps<'/'>) {
  const user = await getSessionUser()
  const unreadCount = user ? await countUnread(user.id) : 0

  return (
    <div
      style={DOCK}
      className="relative flex min-h-full flex-col lg:flex-row lg:[--cust-dock:1rem]"
    >
      {/* Something structured behind the glass bars — a flat page under a blur
          panel reads as a mistake (design-system v2 §2). Transform-free and
          fixed, so it never costs a repaint while the board scrolls. It is the
          FIRST positioned element in the tree, so the opaque sidebar that
          follows paints over it and the rail stays clean. */}
      <div
        aria-hidden
        className="mesh pointer-events-none fixed inset-x-0 top-0 h-80 opacity-70"
      />

      <CustomerSidebar unreadCount={unreadCount} userName={user?.name ?? null} />

      <div className="relative flex min-h-full min-w-0 flex-1 flex-col">
        <CustomerHeader unreadCount={unreadCount} />

        <main className="relative mx-auto w-full max-w-2xl flex-1 px-3 pb-6 lg:max-w-6xl lg:px-8 lg:pb-16 xl:max-w-7xl xl:px-12">
          {children}
        </main>

        <CustomerTabBar unreadCount={unreadCount} />
      </div>
    </div>
  )
}
