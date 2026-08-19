'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { NearbySalon, NearbySort } from '@/lib/availability/types'
import { POLL_LIVE_MS } from '@/lib/constants'
import { useVisibilityPolling } from './useVisibilityPolling'

/**
 * The wait board's data.
 *
 * This is the one read the customer triggers themselves — it needs the browser's
 * geolocation and it has to repeat every 20 s — which is why a Route Handler
 * exists for it at all (blueprint §3). There is no second read path.
 *
 * Two things make the poll invisible:
 *   • `placeholderData: (prev) => prev` on the QueryClient keeps the last list
 *     on screen, so a refresh never flashes a spinner or an empty state.
 *   • TanStack's structural sharing replaces only the numbers that changed, and
 *     `.t-num` / `.t-wait` are tabular, so nothing shifts on the page.
 */

export type NearbyResponse = {
  salons: NearbySalon[]
  generatedAt: string
}

export type UseNearbyInput = {
  lat: number | null
  lng: number | null
  radiusM: number
  sort: NearbySort
  /** Caller gate — e.g. false until the location choice has hydrated. */
  enabled?: boolean
}

export type UseNearbyResult = {
  salons: NearbySalon[]
  generatedAt: string | null
  /** Nothing has ever loaded — this is the only state that may show skeletons. */
  isPending: boolean
  isFetching: boolean
  isError: boolean
  /** There is a list on screen, even if it is the one from before the poll. */
  hasData: boolean
  isOnline: boolean
  refetch: () => void
}

/**
 * ~11 m of precision. Enough for a wait board, and it stops GPS jitter from
 * inventing a new cache key — and a new request — every few seconds.
 */
function roundCoord(value: number): number {
  return Math.round(value * 1e4) / 1e4
}

async function fetchNearby(
  input: { lat: number; lng: number; radiusM: number; sort: NearbySort },
  signal: AbortSignal,
): Promise<NearbyResponse> {
  const query = new URLSearchParams({
    lat: String(input.lat),
    lng: String(input.lng),
    radius: String(Math.round(input.radiusM)),
    sort: input.sort,
  })

  const response = await fetch(`/api/salons/nearby?${query.toString()}`, {
    signal,
    headers: { accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Nearby request failed with ${response.status}`)
  }

  const data = (await response.json()) as Partial<NearbyResponse>
  if (!Array.isArray(data.salons)) {
    throw new Error('Nearby response did not contain a list of salons')
  }

  return { salons: data.salons, generatedAt: data.generatedAt ?? new Date().toISOString() }
}

export function useNearby({
  lat,
  lng,
  radiusM,
  sort,
  enabled = true,
}: UseNearbyInput): UseNearbyResult {
  const roundedLat = lat === null ? null : roundCoord(lat)
  const roundedLng = lng === null ? null : roundCoord(lng)
  const hasPoint = roundedLat !== null && roundedLng !== null
  const wanted = enabled && hasPoint

  // The polling hook needs a way to refetch, and the query needs the interval
  // the polling hook computes. A ref breaks the knot without a second timer.
  const refetchRef = useRef<() => void>(() => {})
  const onResume = useCallback(() => {
    refetchRef.current()
  }, [])

  const { isOnline, refetchInterval } = useVisibilityPolling({
    intervalMs: POLL_LIVE_MS,
    enabled: wanted,
    onResume,
  })

  const query = useQuery({
    queryKey: ['nearby', roundedLat, roundedLng, radiusM, sort] as const,
    queryFn: ({ signal }) => {
      // Not a defensive cast but a precondition. `refetch()` ignores `enabled`
      // entirely, so anything holding a stale handle to this query can reach
      // the queryFn with no point at all — and `String(null)` is a perfectly
      // valid-looking `?lat=null` that only the server rejects. Failing here
      // costs a round trip nobody could have used.
      if (roundedLat === null || roundedLng === null) {
        throw new Error('Nearby was asked for a list before there was a location')
      }
      return fetchNearby({ lat: roundedLat, lng: roundedLng, radiusM, sort }, signal)
    },
    // Offline is not a failure worth retrying into; the last list stays put.
    enabled: wanted && isOnline,
    refetchInterval,
  })

  const { refetch } = query
  useEffect(() => {
    refetchRef.current = () => {
      void refetch()
    }
  }, [refetch])

  const forceRefetch = useCallback(() => {
    void refetch()
  }, [refetch])

  return {
    salons: query.data?.salons ?? [],
    generatedAt: query.data?.generatedAt ?? null,
    isPending: query.isPending,
    isFetching: query.isFetching,
    isError: query.isError,
    hasData: query.data !== undefined,
    isOnline,
    refetch: forceRefetch,
  }
}
