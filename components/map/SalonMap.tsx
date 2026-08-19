'use client'

import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { CircleMarker, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { patchDefaultIcon } from '@/components/map/markerIcon'
import type { LiveStatus, NearbySalon } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { MAP_ATTRIBUTION, MAP_TILE_URL } from '@/lib/constants'
import { formatDistance } from '@/lib/utils/geo'
import { cn } from '@/lib/utils'

/**
 * The map is a TOGGLE, never the default view (design-system §5.1, §8).
 *
 * This whole module — Leaflet, its CSS, its marker images — is behind a
 * `dynamic(..., { ssr: false })` import in WaitBoard, so none of it is in
 * /home's first-load JS. It also touches `window` on import, which is trap §11.7
 * and the reason `ssr: false` is not optional.
 *
 * Markers carry the wait number rather than a generic pin, because the map has
 * to answer the same question the list answers.
 */

patchDefaultIcon()

export type SalonMapProps = {
  salons: NearbySalon[]
  /** Where the customer is — the map opens here when the list is empty. */
  center: { lat: number; lng: number }
  onSelect: (salon: NearbySalon) => void
  className?: string
}

type MarkerTone = 'free' | 'short' | 'long' | 'quiet'

/** Full class strings so Tailwind can see them in the source (§2 palette only). */
const TONE_CLASS: Record<MarkerTone, string> = {
  free: 'bg-enamel text-chalk border-enamel-ink',
  short: 'bg-amber text-ink border-ink',
  long: 'bg-signal text-chalk border-signal',
  quiet: 'bg-mirror text-slate border-line border-dashed',
}

const SHORT_WAIT_MAX = 20

function toneFor(live: LiveStatus): MarkerTone {
  if (!live.isOpen || live.confidence === 'stale') return 'quiet'
  if (live.freeChairs > 0) return 'free'
  return live.waitMin <= SHORT_WAIT_MAX ? 'short' : 'long'
}

export default function SalonMap({ salons, center, onSelect, className }: SalonMapProps) {
  const { locale, n } = useLocale()

  const points = useMemo<[number, number][]>(
    () => salons.map((salon) => [salon.lat, salon.lng] as [number, number]),
    [salons],
  )

  return (
    <div
      className={cn(
        'border-line overflow-hidden rounded-card border',
        'h-[65vh] min-h-80 w-full',
        className,
      )}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={14}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer url={MAP_TILE_URL} attribution={MAP_ATTRIBUTION} maxZoom={19} />

        <FitToSalons points={points} />

        <CircleMarker
          center={[center.lat, center.lng]}
          radius={7}
          pathOptions={{
            color: 'var(--color-enamel)',
            fillColor: 'var(--color-enamel)',
            fillOpacity: 0.35,
            weight: 2,
          }}
        />

        {salons.map((salon) => {
          const tone = toneFor(salon.live)
          const label =
            tone === 'quiet' ? '–' : tone === 'free' ? n(0) : `~${n(salon.live.waitMin)}`
          const title = `${salon.name} · ${formatDistance(salon.distanceM, locale)}`

          return (
            <Marker
              key={salon.id}
              position={[salon.lat, salon.lng]}
              title={title}
              alt={title}
              icon={waitIcon(label, tone)}
              eventHandlers={{ click: () => onSelect(salon) }}
            />
          )
        })}
      </MapContainer>
    </div>
  )
}

/** A pill with the wait number in it, not a teardrop pin. */
function waitIcon(label: string, tone: MarkerTone): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="t-num flex h-8 min-w-11 items-center justify-center rounded-pill border px-2 text-sm shadow-lift ${TONE_CLASS[tone]}">${escapeHtml(label)}</span>`,
    iconSize: [44, 32],
    iconAnchor: [22, 32],
  })
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ??
      char,
  )
}

/** Opens on everything the list is showing, so both views agree. */
function FitToSalons({ points }: { points: [number, number][] }) {
  const map = useMap()

  useEffect(() => {
    if (points.length === 0) return
    map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 16 })
  }, [map, points])

  return null
}

export { SalonMap }
