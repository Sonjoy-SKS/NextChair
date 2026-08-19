'use client'

/**
 * ⚠ THIS MODULE MUST NEVER BE IMPORTED STATICALLY.
 *
 * Leaflet touches `window` the moment it is imported (blueprint §11.7), so this
 * file is the *client-only chunk*. Every consumer loads it like this:
 *
 *     const PinDropMap = dynamic(
 *       () => import('@/components/map/PinDropMap').then((m) => m.PinDropMap),
 *       { ssr: false, loading: () => <MapSkeleton label={t('onb.mapLoading')} /> },
 *     )
 *
 * `ssr: false` is only legal inside a Client Component, which is why the
 * `dynamic()` call lives in OnboardingForm / SettingsForm rather than here.
 *
 * The CSS import below has to be in this module too — pulling it in from a
 * server file would ship Leaflet's stylesheet on routes that have no map.
 */

import 'leaflet/dist/leaflet.css'

import * as L from 'leaflet'
import { Crosshair } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { Button } from '@/components/ui/button'
import { patchDefaultIcon } from '@/components/map/markerIcon'
import { MAP_ATTRIBUTION, MAP_TILE_URL, SEED_CENTER } from '@/lib/constants'
import { useT } from '@/lib/i18n/client'
import type { LatLng } from '@/lib/utils/geo'
import { cn } from '@/lib/utils'

const DEFAULT_ZOOM = 16
const AREA_ZOOM = 14

export type PinDropMapProps = {
  /** `{ lat, lng }` — the same order Leaflet uses. null centres on SEED_CENTER. */
  value: LatLng | null
  onChange: (next: LatLng) => void
  className?: string
}

/** Moves the view when the owner asks to be found. Never on a plain drag. */
function FlyTo({ target }: { target: (LatLng & { key: number }) | null }) {
  const map = useMap()
  useEffect(() => {
    if (!target) return
    map.setView([target.lat, target.lng], Math.max(map.getZoom(), DEFAULT_ZOOM))
  }, [map, target])
  return null
}

/** Tapping the map is faster than dragging the pin across a 360px screen. */
function TapToPlace({ onPick }: { onPick: (next: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })
  return null
}

export function PinDropMap({ value, onChange, className }: PinDropMapProps) {
  const t = useT()
  patchDefaultIcon()

  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [flyTo, setFlyTo] = useState<(LatLng & { key: number }) | null>(null)
  const markerRef = useRef<L.Marker | null>(null)

  // The map is uncontrolled after mount — Leaflet owns the viewport — so the
  // initial centre is captured once and never recomputed.
  const initial = useMemo(
    () => (value ? [value.lat, value.lng] : [SEED_CENTER.lat, SEED_CENTER.lng]) as [number, number],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const position: [number, number] = value
    ? [value.lat, value.lng]
    : [SEED_CENTER.lat, SEED_CENTER.lng]

  const useMyLocation = useCallback(() => {
    setGeoError(null)

    // Guarded: an old Android WebView, or a page served over plain http, has no
    // geolocation at all. Say what to do instead of failing silently.
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoError(t('loc.unavailable'))
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        onChange(next)
        setFlyTo({ ...next, key: Date.now() })
      },
      (error) => {
        setLocating(false)
        // Denied is a choice, not a failure — the marker is still draggable,
        // so this is a hint, never a dead end.
        setGeoError(error.code === error.PERMISSION_DENIED ? t('loc.denied') : t('loc.unavailable'))
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }, [onChange, t])

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="border-line h-72 w-full overflow-hidden rounded-[var(--radius-card)] border">
        <MapContainer
          center={initial}
          zoom={value ? DEFAULT_ZOOM : AREA_ZOOM}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer url={MAP_TILE_URL} attribution={MAP_ATTRIBUTION} maxZoom={19} />
          <TapToPlace onPick={onChange} />
          <FlyTo target={flyTo} />
          <Marker
            position={position}
            draggable
            ref={markerRef}
            eventHandlers={{
              dragend() {
                const marker = markerRef.current
                if (!marker) return
                const next = marker.getLatLng()
                onChange({ lat: next.lat, lng: next.lng })
              },
            }}
          />
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={useMyLocation}
          disabled={locating}
        >
          <Crosshair aria-hidden />
          {locating ? t('loc.locating') : t('onb.useMyLocation')}
        </Button>

        {/* The pin is a map interaction, so its value is also stated in text —
            that is the only thing here a screen reader can read back. */}
        <p className="t-meta text-slate min-w-0" data-live>
          <span className="t-num">{position[0].toFixed(5)}</span>
          {', '}
          <span className="t-num">{position[1].toFixed(5)}</span>
        </p>
      </div>

      <p className="t-meta text-slate">{t('onb.pinHint')}</p>

      {geoError ? (
        <p role="alert" className="t-meta text-signal-ink font-medium">
          {geoError}
        </p>
      ) : null}
    </div>
  )
}

export default PinDropMap
