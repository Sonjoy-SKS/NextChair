import Link from 'next/link'
import { redirect } from 'next/navigation'
import { count, eq } from 'drizzle-orm'
import { AdminSidebar, AdminTabBar } from '@/components/admin/AdminNav'
import { LanguageToggle } from '@/components/nav/LanguageToggle'
import { getSessionUser, homePathForRole } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { salons } from '@/lib/db/schema'
import { getT } from '@/lib/i18n/server'
import { APP_NAME } from '@/lib/constants'
import type { Role } from '@/lib/db/schema'

/**
 * The whole `(admin)` group is gated here.
 *
 * `middleware.ts` only proves a session cookie is present — it never reads a
 * role, and it is not a security boundary. This does read the role, from the
 * session row on the server, and a customer who types `/admin/salons` is sent
 * to their own home instead of being shown a screen they cannot use. Every
 * action behind every button re-checks with `requireAdmin()` anyway, so even a
 * rendered control would change nothing.
 *
 * Layout: this is the one desktop-first surface in the product. Moderation is
 * done sitting down on a wide screen, so the rail is the primary navigation and
 * the bottom bar is the 360px fallback — the reverse of the customer and owner
 * shells, on purpose. The console is capped at 96rem rather than the 80rem the
 * rest of the app uses: a data table wants the width, and a moderator on a
 * 1920px monitor should not be reading a phone layout with 640px of empty
 * margin either side of it.
 */

/** Live moderation state, never a cached snapshot. */
export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: LayoutProps<'/'>) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const role: Role =
    user.role === 'owner' || user.role === 'admin' ? user.role : 'customer'
  if (role !== 'admin') redirect(homePathForRole(role))

  const t = await getT()
  const pendingCount = await countPending()

  return (
    <div className="bg-mirror flex min-h-full flex-col">
      <header className="border-line bg-chalk sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-16 w-full max-w-[96rem] items-center justify-between gap-3 px-4 lg:px-8">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <Link href="/admin/salons" className="t-h2 text-enamel-ink shrink-0">
              {APP_NAME}
            </Link>
            <span className="t-print text-slate truncate">{t('profile.adminPanel')}</span>
          </div>

          <div className="flex items-center gap-1">
            <LanguageToggle />
            {/* The rail carries this on desktop; here it is the only way to it. */}
            <Link
              href="/profile"
              className="t-meta text-slate hover:text-ink hover:bg-mirror inline-flex h-11 items-center rounded-[var(--radius-card)] px-3 transition-colors duration-[var(--duration-fast)] lg:hidden"
            >
              {t('profile.title')}
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[96rem] flex-1 gap-6 px-4 py-6 lg:gap-8 lg:px-8 lg:py-8">
        <AdminSidebar
          className="hidden lg:flex"
          adminName={user.name}
          adminEmail={user.email}
          pendingCount={pendingCount}
        />
        <main className="min-w-0 flex-1 pb-6">{children}</main>
      </div>

      <AdminTabBar className="lg:hidden" pendingCount={pendingCount} />
    </div>
  )
}

/**
 * How deep the queue is. One indexed COUNT, and a failure here must never take
 * the panel down with it — the badge is a caption, so a broken read simply
 * means no badge rather than an error page over a working list.
 */
async function countPending(): Promise<number | null> {
  try {
    const [row] = await db
      .select({ n: count() })
      .from(salons)
      .where(eq(salons.status, 'pending'))
    return row?.n ?? 0
  } catch (error) {
    console.error('[admin/layout:pending]', error)
    return null
  }
}
