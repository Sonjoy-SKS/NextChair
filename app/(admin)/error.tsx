'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'

/**
 * Only genuine bugs reach here. A refused decision, a stale list, a salon that
 * moved between the render and the click — all of those are returned as values
 * by the Server Actions and rendered where they happened.
 *
 * The way out is the salon list rather than the customer wait board: an admin
 * who hits this is mid-moderation and wants the queue back, not /home.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useT()

  useEffect(() => {
    console.error('[admin/boundary]', error)
  }, [error])

  return (
    <div className="bento flex min-h-[60vh] items-center justify-center p-6">
      <ErrorState
        icon={<TriangleAlert className="size-8" aria-hidden />}
        title={t('admin.loadFailed')}
        body={t('admin.loadFailedBody')}
        onRetry={reset}
        action={
          <Button variant="ghost" render={<Link href="/admin/salons" />}>
            {t('admin.backToSalons')}
          </Button>
        }
      />
    </div>
  )
}
