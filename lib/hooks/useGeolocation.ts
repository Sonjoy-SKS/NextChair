'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { distanceMeters } from '@/lib/utils/geo'

/**
 * Where is the customer, and what do we call that place?
 *
 * Three rules from design-system §5.1, in order of how easy they are to break:
 *
 * 1. Ask with an explanation BEFORE the browser prompt. The OS dialog gives no
 *    reason, and a customer who taps Block once is very hard to win back.
 * 2. Never a dead end. Denied, unavailable, timed out — every branch lands on
 *    the area picker.
 * 3. Never a nag. The choice is remembered; we only ask again when the customer
 *    taps [change] themselves.
 *
 * It also resolves a fix to an AREA NAME. The board says "Near Bashundhara",
 * never "Near 23.8188, 90.4260" — coordinates are not a place a person knows.
 */

/* ── the areas a Dhaka customer would name ───────────────────────────────── */

export type DhakaArea = {
  id: string
  /** A proper noun, spelled the same in both locales. */
  name: string
  lat: number
  lng: number
}

export const DHAKA_AREAS: readonly DhakaArea[] = [
  { id: 'bashundhara', name: 'Bashundhara', lat: 23.8188, lng: 90.426 },
  { id: 'dhanmondi', name: 'Dhanmondi', lat: 23.7509, lng: 90.3752 },
  { id: 'gulshan', name: 'Gulshan', lat: 23.7936, lng: 90.4142 },
  { id: 'banani', name: 'Banani', lat: 23.7937, lng: 90.4037 },
  { id: 'mohakhali', name: 'Mohakhali', lat: 23.7784, lng: 90.4053 },
  { id: 'uttara', name: 'Uttara', lat: 23.8759, lng: 90.3795 },
  { id: 'mirpur', name: 'Mirpur', lat: 23.8069, lng: 90.3687 },
  { id: 'baridhara', name: 'Baridhara', lat: 23.8043, lng: 90.4213 },
  { id: 'motijheel', name: 'Motijheel', lat: 23.733, lng: 90.4172 },
  { id: 'farmgate', name: 'Farmgate', lat: 23.7583, lng: 90.3897 },
  { id: 'shyamoli', name: 'Shyamoli', lat: 23.7746, lng: 90.3654 },
  { id: 'rampura', name: 'Rampura', lat: 23.7614, lng: 90.4192 },
  { id: 'badda', name: 'Badda', lat: 23.7806, lng: 90.4258 },
  { id: 'khilgaon', name: 'Khilgaon', lat: 23.75, lng: 90.426 },
]

/** Past this, calling a fix "Near Uttara" would be a lie, so we say nothing. */
const AREA_LABEL_MAX_M = 25_000

export function nearestArea(lat: number, lng: number): DhakaArea | null {
  let best: DhakaArea | null = null
  let bestM = Number.POSITIVE_INFINITY
  for (const area of DHAKA_AREAS) {
    const m = distanceMeters({ lat, lng }, { lat: area.lat, lng: area.lng })
    if (m < bestM) {
      bestM = m
      best = area
    }
  }
  return best !== null && bestM <= AREA_LABEL_MAX_M ? best : null
}

/* ── the remembered choice ───────────────────────────────────────────────── */

export type LocationSource = 'device' | 'area'

export type LocationChoice = {
  source: LocationSource
  lat: number
  lng: number
  /** null when the fix is nowhere near an area we can name. */
  areaId: string | null
  /** What the location line prints. Never coordinates. */
  areaName: string | null
}

export type GeoErrorKind = 'denied' | 'unavailable' | 'timeout'

export type GeoPhase =
  /** Still server-rendered — the stored choice is unknowable, so show skeletons. */
  | 'hydrating'
  /** The explainer + area picker is on screen. */
  | 'asking'
  /** The browser is working on a fix. */
  | 'locating'
  | 'ready'

export type UseGeolocationResult = {
  phase: GeoPhase
  choice: LocationChoice | null
  error: GeoErrorKind | null
  /** The gate should be on screen. */
  isAsking: boolean
  /** Explain first, then call this — it is what triggers the browser prompt. */
  requestDevice: () => void
  chooseArea: (areaId: string) => void
  /** [change] — reopens the gate without throwing away the current choice. */
  reopen: () => void
  /** Close the gate again. Only offered once a choice exists. */
  dismiss: () => void
}

const STORAGE_KEY = 'nc.location'
const GEO_TIMEOUT_MS = 10_000
const GEO_MAX_AGE_MS = 5 * 60_000

function parseChoice(raw: string): LocationChoice | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const value = parsed as Partial<LocationChoice>
    if (typeof value.lat !== 'number' || typeof value.lng !== 'number') return null
    if (!Number.isFinite(value.lat) || !Number.isFinite(value.lng)) return null
    if (value.source !== 'device' && value.source !== 'area') return null
    return {
      source: value.source,
      lat: value.lat,
      lng: value.lng,
      areaId: typeof value.areaId === 'string' ? value.areaId : null,
      areaName: typeof value.areaName === 'string' ? value.areaName : null,
    }
  } catch {
    // Hand-edited or half-written JSON. Asking again is a fine recovery.
    return null
  }
}

function readStored(): LocationChoice | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw === null ? null : parseChoice(raw)
  } catch {
    // Private mode / blocked storage.
    return null
  }
}

/*
 * A tiny store rather than useState + an effect. The choice has to survive a
 * reload, has to be identical in every component that asks, and must not be
 * read during the server render — which is exactly what useSyncExternalStore
 * with a null server snapshot gives us, with no hydration mismatch and no
 * setState-in-an-effect.
 *
 * `current` is the authority, not localStorage: when storage is blocked the
 * choice still holds for the session instead of silently failing to save and
 * leaving the customer stuck on the gate.
 */
let current: LocationChoice | null | undefined
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function getChoiceSnapshot(): LocationChoice | null {
  if (current === undefined) current = readStored()
  return current
}

const getServerChoice = (): LocationChoice | null => null

function subscribeChoice(onChange: () => void): () => void {
  listeners.add(onChange)
  // Another tab picked an area: follow it rather than showing two answers.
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

function commitChoice(next: LocationChoice): void {
  current = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Not being able to remember is smaller than crashing the board.
  }
  emit()
}

/* ── the store, without the permission flow ──────────────────────────────
   The account screen shows and edits the remembered area, but it must not be
   able to trigger a browser permission prompt just by rendering. These three
   read and write exactly the same store `useGeolocation` uses — so changing the
   area on /profile moves the board in the same tab, with no reload — while
   leaving the "ask on first visit" effects behind. */

/** The remembered choice, or null. Never asks for anything. */
export function useStoredLocation(): LocationChoice | null {
  return useSyncExternalStore(subscribeChoice, getChoiceSnapshot, getServerChoice)
}

/** Remember an area by id. `false` means the id is not one of ours. */
export function setAreaChoice(areaId: string): boolean {
  const area = DHAKA_AREAS.find((a) => a.id === areaId)
  if (!area) return false
  commitChoice({
    source: 'area',
    lat: area.lat,
    lng: area.lng,
    areaId: area.id,
    areaName: area.name,
  })
  return true
}

/** Forget it. The next visit to the board opens the gate again. */
export function clearLocationChoice(): void {
  current = null
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Blocked storage: the in-memory clear still holds for this session.
  }
  emit()
}

/** Hydration flag with no effect and no mismatch: false on the server pass. */
const subscribeNever = (): (() => void) => () => {}
const alwaysTrue = (): boolean => true
const alwaysFalse = (): boolean => false

function deviceChoice(lat: number, lng: number): LocationChoice {
  const area = nearestArea(lat, lng)
  return { source: 'device', lat, lng, areaId: area?.id ?? null, areaName: area?.name ?? null }
}

async function permissionState(): Promise<PermissionState | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions) return null
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state
  } catch {
    // Some browsers throw on the geolocation descriptor. Treat as unknown.
    return null
  }
}

export function useGeolocation(): UseGeolocationResult {
  const choice = useSyncExternalStore(subscribeChoice, getChoiceSnapshot, getServerChoice)
  const hydrated = useSyncExternalStore(subscribeNever, alwaysTrue, alwaysFalse)

  const [asking, setAsking] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<GeoErrorKind | null>(null)

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('unavailable')
      setAsking(true)
      return
    }

    setLocating(true)
    setError(null)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        commitChoice(deviceChoice(position.coords.latitude, position.coords.longitude))
        setLocating(false)
        setAsking(false)
        setError(null)
      },
      (positionError) => {
        setLocating(false)
        setError(
          positionError.code === positionError.PERMISSION_DENIED
            ? 'denied'
            : positionError.code === positionError.TIMEOUT
              ? 'timeout'
              : 'unavailable',
        )
        // Every failure lands on the area picker. Never a dead end.
        setAsking(true)
      },
      { enableHighAccuracy: false, timeout: GEO_TIMEOUT_MS, maximumAge: GEO_MAX_AGE_MS },
    )
  }, [])

  /*
   * First visit only. A remembered choice short-circuits this, which is the
   * whole no-nag rule; and if the permission was already granted on an earlier
   * visit there is no prompt coming, so the explainer would just be a screen in
   * the way.
   */
  useEffect(() => {
    if (!hydrated || choice !== null) return

    let cancelled = false
    void (async () => {
      const state = await permissionState()
      if (cancelled) return
      if (state === 'granted') locate()
      else setAsking(true)
    })()

    return () => {
      cancelled = true
    }
  }, [hydrated, choice, locate])

  /*
   * The "denied, then granted later in browser settings" case. Without this the
   * customer fixes the permission, comes back, and the board is still stuck on
   * whatever area they picked in frustration.
   */
  useEffect(() => {
    let cancelled = false
    let status: PermissionStatus | null = null

    const onChange = () => {
      if (status?.state !== 'granted') return
      // An explicit area pick is a decision; do not silently overrule it.
      if (current?.source === 'area') return
      locate()
    }

    void (async () => {
      try {
        if (typeof navigator === 'undefined' || !navigator.permissions) return
        const result = await navigator.permissions.query({ name: 'geolocation' })
        if (cancelled) return
        status = result
        result.addEventListener('change', onChange)
      } catch {
        // No Permissions API — the manual [change] path still works.
      }
    })()

    return () => {
      cancelled = true
      status?.removeEventListener('change', onChange)
    }
  }, [locate])

  const chooseArea = useCallback((areaId: string) => {
    if (!setAreaChoice(areaId)) return
    setAsking(false)
    setLocating(false)
    setError(null)
  }, [])

  const reopen = useCallback(() => {
    setError(null)
    setAsking(true)
  }, [])

  const dismiss = useCallback(() => {
    setAsking(false)
    setError(null)
  }, [])

  const phase: GeoPhase = !hydrated
    ? 'hydrating'
    : locating
      ? 'locating'
      : asking
        ? 'asking'
        : 'ready'

  return {
    phase,
    choice,
    error,
    isAsking: hydrated && (asking || locating),
    requestDevice: locate,
    chooseArea,
    reopen,
    dismiss,
  }
}
