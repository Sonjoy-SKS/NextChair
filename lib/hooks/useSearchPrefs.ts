'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { MAX_RADIUS_M, MIN_RADIUS_M } from '@/lib/availability/constants'

/**
 * How far the wait board looks, remembered.
 *
 * Before this existed the radius was plain `useState` inside `WaitBoard`, so
 * every reload went back to 3 km — which is wrong for the customer who lives in
 * a thin part of the city and widens it to 10 km every single time.
 *
 * ⚠ THIS DEVICE ONLY. It is `localStorage`, not a column: `user` is a Better
 * Auth table and adding a preferences column is a migration, which CLAUDE.md
 * says to ask about rather than improvise. The profile screen says so on the
 * row, because a setting that silently fails to follow you to your other phone
 * is worse than one that admits it won't.
 *
 * Same shape as the location store in `useGeolocation`: a module-level value
 * plus `useSyncExternalStore`, so the choice is identical in the profile row
 * and on the board, survives a reload, and is never read during the server
 * render. `current` — not localStorage — is the authority, so a browser with
 * storage blocked still holds the choice for the session.
 */

const STORAGE_KEY = 'nc.radius'

/** `undefined` = never read; `null` = read, nothing stored. */
let current: number | null | undefined
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function readStored(): number | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return null
    const value = Number(raw)
    if (!Number.isFinite(value)) return null
    // A hand-edited key must not be able to ask the engine for a 900 km sweep.
    if (value < MIN_RADIUS_M || value > MAX_RADIUS_M) return null
    return Math.round(value)
  } catch {
    // Private mode / blocked storage.
    return null
  }
}

function getSnapshot(): number | null {
  if (current === undefined) current = readStored()
  return current
}

/** Stable across calls, which `useSyncExternalStore` requires of the server pass. */
const getServerSnapshot = (): number | null => null

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  // Another tab changed it: follow rather than showing two answers.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return
    current = readStored()
    onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

export type UseDefaultRadiusResult = {
  radiusM: number
  setRadiusM: (radiusM: number) => void
  /** false until the stored value has been read — the row shows a skeleton. */
  isStored: boolean
}

export function useDefaultRadius(fallbackM: number): UseDefaultRadiusResult {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const setRadiusM = useCallback((next: number) => {
    const clamped = Math.round(Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, next)))
    current = clamped
    try {
      window.localStorage.setItem(STORAGE_KEY, String(clamped))
    } catch {
      // Not being able to remember is smaller than crashing the board.
    }
    emit()
  }, [])

  return { radiusM: stored ?? fallbackM, setRadiusM, isStored: stored !== null }
}
