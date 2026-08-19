'use client'

import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from '@/components/ui/sonner'
import { LocaleProvider } from '@/lib/i18n/client'
import type { Locale } from '@/lib/i18n'

/**
 * TanStack Query is here for the polling screens only — the live board and the
 * owner's queue. Everything else is a Server Component and never touches it.
 */
export function Providers({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Live data is never cached across a reload — it is a wait time.
            staleTime: 0,
            gcTime: 5 * 60_000,
            retry: 1,
            refetchOnWindowFocus: true,
            // The board must never flash a spinner on a refresh; it updates the
            // numbers in place instead (design-system §5.1).
            placeholderData: <T,>(previous: T) => previous,
          },
        },
      }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider locale={locale}>
        {children}
        {/* Bottom, not top: every shell in this app has a sticky header, and a
            top-centred toast lands on top of it — covering the owner's OPEN
            switch and the customer's back button at the exact moment something
            has just gone wrong and they want to react to it.

            The offset clears the phone's bottom tab bar and home indicator.
            `--cust-dock` is published by the customer shell (tab bar height on a
            phone, a plain gutter from `lg`); the fallback covers every other
            route group, which has no bottom bar to clear. */}
        <Toaster
          position="bottom-center"
          offset="var(--cust-dock, 1rem)"
          mobileOffset="var(--cust-dock, 1rem)"
        />
      </LocaleProvider>
    </QueryClientProvider>
  )
}
