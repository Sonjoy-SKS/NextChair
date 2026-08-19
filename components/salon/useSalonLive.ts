'use client'

import { useQuery } from '@tanstack/react-query'
import type { LiveStatus } from '@/lib/availability/types'
import { POLL_LIVE_MS } from '@/lib/constants'

/**
 * One live poll per salon page, however many things are reading it.
 *
 * The desktop salon page shows the same numbers twice — inline under the cover
 * and again in the sticky booking panel on the right — and a second `useQuery`
 * with its own key would have meant a second request every twenty seconds for
 * data that is already in the cache. Same key, same options, so TanStack shares
 * one observer group and one timer between every caller.
 *
 * The first paint carries a real number, handed down from the Server Component:
 * a wait board that starts blank and fills in after hydration is a wait board
 * nobody trusts.
 */

export type LiveResponse = {
  live: LiveStatus
  nowServingSerial: number | null
  generatedAt: string
}

/** Constant, so it is not a fresh object on every render. */
const NEVER = new Date(0).toISOString()

export function useSalonLive(salonId: string, initialLive: LiveStatus): LiveStatus {
  const { data } = useQuery({
    queryKey: ['salon', salonId, 'live'],
    queryFn: async (): Promise<LiveResponse> => {
      const response = await fetch(`/api/salons/${salonId}/live`, { cache: 'no-store' })
      if (!response.ok) throw new Error(String(response.status))
      return (await response.json()) as LiveResponse
    },
    initialData: {
      live: initialLive,
      nowServingSerial: initialLive.nowServingSerial,
      generatedAt: NEVER,
    },
    // Paused on a hidden tab: a phone in a pocket must not poll for an hour.
    refetchInterval: () =>
      typeof document !== 'undefined' && document.hidden ? false : POLL_LIVE_MS,
    refetchIntervalInBackground: false,
  })

  return data.live
}
