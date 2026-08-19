'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { CalendarX } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'

/**
 * The calendar's own boundary. Without it a failed `loadDay()` fell all the way
 * to the app-level error page, which throws the owner out of the dashboard shell
 * — no tab bar, no way back to the board, on the one screen they open when a
 * customer is standing in front of them asking about tomorrow.
 *
 * The page already returns an in-place ErrorState for a failed read; this
 * catches everything else, so it offers the way out the in-place state cannot:
 * back to the board.
 */
export default function CalendarError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useT()

  useEffect(() => {
    console.error('[dashboard/calendar:boundary]', error)
  }, [error])

  return (
    <main className="flex min-h-full flex-1 items-center justify-center px-4 py-16">
      <ErrorState
        icon={<CalendarX className="size-6" aria-hidden />}
        title={t('err.serverTitle')}
        body={t('err.serverBody')}
        onRetry={reset}
        action={
          <Button variant="secondary" render={<Link href="/dashboard/today" />}>
            {t('owner.today')}
          </Button>
        }
      />
    </main>
  )
}
