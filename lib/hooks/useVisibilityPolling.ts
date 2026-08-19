'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * When is it honest to be polling?
 *
 * A wait time is only worth fetching if somebody is looking at it. Polling a
 * hidden tab burns mobile data and Neon compute hours for a number nobody will
 * read, so the board pauses on `visibilitychange` and resumes — with an
 * immediate refetch, never a stale number — when the tab comes back.
 *
 * This lives in its own hook because the owner's today board (10 s) needs the
 * exact same behaviour as the customer's wait board (20 s), and two copies of
 * this logic would drift.
 */

/* ── document visibility ─────────────────────────────────────────────────── */

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

const getVisibility = (): boolean => document.visibilityState === 'visible'
/** The server has no tab. Assume visible so the first paint is the live one. */
const getServerVisibility = (): boolean => true

export function useDocumentVisible(): boolean {
  return useSyncExternalStore(subscribeVisibility, getVisibility, getServerVisibility)
}

/* ── network ─────────────────────────────────────────────────────────────── */

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const getOnline = (): boolean => navigator.onLine
const getServerOnline = (): boolean => true

/**
 * `navigator.onLine` is a floor, not a guarantee: it is false only when the
 * device knows it has no link. That is exactly what the board needs — enough to
 * stop retrying and to say "showing the last list we loaded" instead of
 * blanking the screen.
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnline, getServerOnline)
}

/* ── the hook ────────────────────────────────────────────────────────────── */

export type VisibilityPollingOptions = {
  /** Poll interval in ms while the tab is visible and online. */
  intervalMs: number
  /** Caller-side gate — e.g. false until we know where the customer is. */
  enabled?: boolean
  /** Fired once each time polling resumes. Refetch here, do not wait a tick. */
  onResume?: () => void
}

export type VisibilityPolling = {
  isVisible: boolean
  isOnline: boolean
  /** enabled && visible && online. */
  isPolling: boolean
  /** Feed straight into TanStack Query's `refetchInterval`. */
  refetchInterval: number | false
}

export function useVisibilityPolling({
  intervalMs,
  enabled = true,
  onResume,
}: VisibilityPollingOptions): VisibilityPolling {
  const isVisible = useDocumentVisible()
  const isOnline = useOnlineStatus()
  // A resume is about the TAB waking up, not about the caller's gate opening.
  // Those are two different events and only this one is a resume.
  const isAwake = isVisible && isOnline
  const isPolling = enabled && isAwake

  // Kept in a ref so a new inline callback on every render does not count as a
  // resume — only an actual paused → polling edge does.
  const onResumeRef = useRef(onResume)
  useEffect(() => {
    onResumeRef.current = onResume
  })

  // Seeded with the first value, so mounting is not a "resume": the query is
  // already fetching on mount and a second request would be pure waste.
  //
  // ⚠ The edge is `isAwake`, NEVER `isPolling`. `enabled` flipping false → true
  // is the caller learning something — where the customer is, which salon this
  // is — and the query starts itself the moment it becomes enabled, so firing
  // `onResume` as well is the same "pure waste" the mount case avoids. Worse
  // than waste, in fact: TanStack sets a query's options in an effect of its
  // own, and this hook is called BEFORE `useQuery`, so a resume on the enabled
  // edge runs `refetch()` against the PREVIOUS render's options. /home did
  // exactly that and requested `?lat=null&lng=null` on every single visit.
  const wasAwake = useRef(isAwake)
  useEffect(() => {
    const resumed = isAwake && !wasAwake.current
    wasAwake.current = isAwake
    if (resumed && enabled) onResumeRef.current?.()
  }, [isAwake, enabled])

  return {
    isVisible,
    isOnline,
    isPolling,
    refetchInterval: isPolling ? intervalMs : false,
  }
}
