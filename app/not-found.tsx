import Link from 'next/link'
import { ArrowRight, Scissors } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { getSessionUser, homePathForRole } from '@/lib/auth/guards'
import { getLocaleAndT } from '@/lib/i18n/server'
import { localiseDigits } from '@/lib/i18n'
import type { Role } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * A 404 should look like a page somebody designed, not like the wall a crash
 * left behind — so it gets the same mesh ground and the same bento surface as
 * every other screen, and it offers the two doors that actually exist.
 *
 * ⚠ The primary door used to be a hard-coded `/home`, which sits behind the
 * middleware gate. A signed-out visitor who mistyped a salon URL therefore got
 * a 404, tapped the only obvious way out, and landed on a login form — two
 * dead ends in a row. The session decides where "home" is: the wait board for a
 * customer, the dashboard for an owner, the panel for an admin, and the front
 * page for somebody who has no account yet.
 *
 * The numeral is localised: a Bangla reader gets ৪০৪, the same as every other
 * number in the product.
 */
export default async function NotFound() {
  const { locale, t } = await getLocaleAndT()
  const user = await getSessionUser()

  const role: Role | null = user
    ? user.role === 'owner' || user.role === 'admin'
      ? user.role
      : 'customer'
    : null

  const homeHref = role ? homePathForRole(role) : '/'
  // The label has to name the destination the href actually goes to: "Go to the
  // wait board" under a button that opens the moderation panel is a small lie
  // the reader finds out about immediately.
  const homeLabel = t(
    role === 'owner'
      ? 'owner.dashboard'
      : role === 'admin'
        ? 'profile.adminPanel'
        : role === 'customer'
          ? 'err.goHome'
          : 'mk.backToSite',
  )

  return (
    <main className="mesh relative flex min-h-full flex-1 items-center justify-center overflow-hidden px-4 py-16 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="float absolute -top-24 left-1/4 size-72 rounded-[var(--radius-pill)] bg-enamel/20 blur-3xl" />
        <span
          className="float absolute -bottom-28 right-1/4 size-64 rounded-[var(--radius-pill)] bg-violet/15 blur-3xl"
          style={{ animationDelay: '-11s' }}
        />
      </div>

      <div className="bento relative w-full max-w-lg p-8 text-center shadow-[var(--shadow-lg)] sm:p-12 lg:max-w-xl lg:p-14">
        <span className="t-print inline-flex items-center rounded-[var(--radius-pill)] border border-line bg-mirror-deep px-3 py-1.5 text-slate">
          {t('mk.notFoundEyebrow')}
        </span>

        <p aria-hidden="true" className="t-hero t-gradient mt-6">
          {localiseDigits(404, locale)}
        </p>

        <h1 className="t-h1 mt-4 text-balance text-ink">{t('err.notFoundTitle')}</h1>
        <p className="t-body mx-auto mt-3 max-w-[46ch] text-pretty text-slate">
          {t('err.notFoundBody')}
        </p>

        <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
          <Link
            href={homeHref}
            className={cn(buttonVariants({ variant: 'primary', size: 'lg' }))}
          >
            {homeLabel}
            <ArrowRight aria-hidden="true" />
          </Link>
          {/* Only offered when it is a second destination rather than a repeat
              of the button beside it. */}
          {role ? (
            <Link href="/" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}>
              <Scissors aria-hidden="true" />
              {t('mk.backToSite')}
            </Link>
          ) : (
            <Link
              href="/signup"
              className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}
            >
              <Scissors aria-hidden="true" />
              {t('auth.signup')}
            </Link>
          )}
        </div>
      </div>
    </main>
  )
}
