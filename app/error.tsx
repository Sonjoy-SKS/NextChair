'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Only genuine bugs reach here. Expected failures — a taken slot, a closed
 * salon, a rejected transition — are returned as values by the Server Actions
 * and rendered in place.
 *
 * The copy does not apologise (design-system v1 §7.4, still binding). It says
 * what happened, says the failure is recorded, and offers the two things that
 * still work: retry, and the wait board.
 *
 * `error.digest` is the id in the server log. Showing it costs nothing and
 * turns "it broke" into something somebody can actually look up.
 *
 * ⚠ The second door is the front page, not `/home`. This is a client boundary
 * with no session to read, and `/home` sits behind the middleware gate — so a
 * signed-out visitor who hit a bug used to be sent from an error screen to a
 * login form. `/` is the one address that works for everybody and routes a
 * signed-in visitor onward from there.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[boundary]', error)
  }, [error])

  const t = useT()

  return (
    <main className="mesh relative flex min-h-full flex-1 items-center justify-center overflow-hidden px-4 py-16 lg:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="float absolute -top-24 right-1/4 size-72 rounded-[var(--radius-pill)] bg-signal/15 blur-3xl" />
        <span
          className="float absolute -bottom-28 left-1/4 size-64 rounded-[var(--radius-pill)] bg-amber/15 blur-3xl"
          style={{ animationDelay: '-13s' }}
        />
      </div>

      <div
        role="alert"
        className="bento relative w-full max-w-lg p-8 text-center shadow-[var(--shadow-lg)] sm:p-12 lg:max-w-xl lg:p-14"
      >
        <span className="t-print inline-flex items-center rounded-[var(--radius-pill)] border border-signal/25 bg-signal-soft px-3 py-1.5 text-signal-ink">
          {t('mk.errorEyebrow')}
        </span>

        {/* A torn ticket: the object the whole product is built around, in the
            one state it is not supposed to be in. */}
        <svg
          viewBox="0 0 132 80"
          role="presentation"
          aria-hidden="true"
          focusable="false"
          className="scale-in mx-auto mt-6 h-20 w-auto"
        >
          <circle cx="66" cy="40" r="34" className="fill-signal-soft" />
          <g transform="rotate(-8 44 44)">
            <path
              d="M24 31a10 10 0 0 1 10-10h26l-4 7 6 6-6 7 5 7-5 6 4 8H34a10 10 0 0 1-10-10Z"
              className="fill-chalk stroke-line"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="40" cy="41" r="4" className="fill-signal-soft" />
          </g>
          <g transform="rotate(7 92 38)">
            <path
              d="M66 18h28a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10H66l4-8-5-6 5-7-6-6 6-7Z"
              className="fill-chalk stroke-line"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <rect x="75" y="29" width="21" height="6" rx="3" className="fill-mirror-deep" />
            <rect x="75" y="41" width="13" height="5" rx="2.5" className="fill-mirror-deep" />
          </g>
        </svg>

        <h1 className="t-h1 mt-6 text-balance text-ink">{t('err.serverTitle')}</h1>
        <p className="t-body mx-auto mt-3 max-w-[46ch] text-pretty text-slate">
          {t('err.serverBody')}
        </p>

        <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
          <Button type="button" variant="primary" size="lg" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            {t('action.retry')}
          </Button>
          <Link href="/" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}>
            {t('mk.backToSite')}
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>

        {error.digest ? (
          <p className="t-meta mt-6 text-slate">
            <span className="t-num">{t('mk.errorDigest', { id: error.digest })}</span>
          </p>
        ) : null}
      </div>
    </main>
  )
}
