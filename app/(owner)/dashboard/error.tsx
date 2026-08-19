'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { TriangleAlert } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'

/**
 * The dashboard's own boundary.
 *
 * Every owner screen had an in-place error state for a read it EXPECTED to be
 * able to fail — the services query, the blocks query, `loadDay`. Nothing caught
 * the rest: a thrown render, a bad payload, a failed `loadBoard`. Those fell all
 * the way to the app-level error page, which throws the owner out of the shell
 * entirely — no sidebar, no tab bar, no way back to the board, on a screen they
 * opened because a customer is standing in front of them.
 *
 * This one renders inside the layout, so the nav survives the failure and there
 * is always a way back to the two buttons that matter.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useT()

  useEffect(() => {
    console.error('[dashboard:boundary]', error)
  }, [error])

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <ErrorState
        icon={<TriangleAlert className="size-6" aria-hidden />}
        title={t('err.serverTitle')}
        body={t('err.serverBody')}
        onRetry={reset}
        action={
          <Button variant="secondary" render={<Link href="/dashboard/today" />}>
            {t('owner.today')}
          </Button>
        }
      />
    </div>
  )
}
