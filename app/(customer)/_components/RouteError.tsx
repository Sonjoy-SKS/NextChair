'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { buttonVariants } from '@/components/ui/button'
import type { MessageKey } from '@/lib/i18n'
import { useT } from '@/lib/i18n/client'

/**
 * The body of every `error.tsx` in the customer group.
 *
 * Why these exist: `/salon/[slug]`, `/salon/[slug]/book`, `/serial/[id]`,
 * `/bookings` and `/profile` all read Drizzle straight from a Server Component.
 * Without a boundary in the segment, one slow Neon connection replaces the WHOLE
 * app with the root `app/error.tsx` — nav bar gone, back button gone, and the
 * customer's only route back is the browser. A segment boundary keeps the shell
 * and the tab bar mounted and offers `reset()`, which re-runs just that segment.
 *
 * The copy names the screen that failed rather than the machine that broke
 * (design-system §7.4): "Could not load this salon", not "500".
 *
 * `_components` is a private folder — Next never routes it.
 */
export function RouteError({
  error,
  reset,
  titleKey,
  scope,
}: {
  error: Error & { digest?: string }
  reset: () => void
  /** What failed, in the customer's words. */
  titleKey: MessageKey
  /** Log prefix, so the console says which segment gave up. */
  scope: string
}) {
  useEffect(() => {
    console.error(`[boundary:${scope}]`, error)
  }, [error, scope])

  const t = useT()

  return (
    <div className="py-8">
      <ErrorState
        icon={<TriangleAlert className="size-5" aria-hidden />}
        title={t(titleKey)}
        body={t('err.retryBody')}
        onRetry={reset}
        action={
          <Link href="/home" className={buttonVariants({ variant: 'ghost' })}>
            {t('err.goHome')}
          </Link>
        }
      />
    </div>
  )
}

export default RouteError
