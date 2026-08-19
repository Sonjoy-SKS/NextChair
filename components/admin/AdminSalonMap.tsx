'use client'

import dynamic from 'next/dynamic'
import { MapSkeleton } from '@/components/map/MapSkeleton'
import { useT } from '@/lib/i18n/client'
import type { LiveStatus, NearbySalon } from '@/lib/availability/types'

/**
 * The pin, as the customer's own map would draw it.
 *
 * This reuses `components/map/SalonMap` untouched rather than growing a second
 * map: an admin checking a location wants to see the marker the wait board will
 * actually paint, on the same tiles, at the same zoom. Feeding it a one-element
 * array is the cheapest honest way to get that.
 *
 * ⚠ `SalonMap` touches `window` at import time (Leaflet's icon prototype patch),
 * so `ssr: false` is not a preference — without it the route throws during
 * render. The skeleton is the height of the real map so nothing jumps.
 */

const SalonMap = dynamic(() => import('@/components/map/SalonMap'), {
  ssr: false,
  loading: () => <MapSkeleton className="h-72" />,
})

export type AdminSalonMapProps = {
  id: string
  slug: string
  name: string
  area: string | null
  city: string | null
  coverImageUrl: string | null
  phone: string | null
  lat: number
  lng: number
  /** Computed server-side from the same engine the customer's board uses. */
  live: LiveStatus
}

export function AdminSalonMap(props: AdminSalonMapProps) {
  const t = useT()

  const salon: NearbySalon = {
    id: props.id,
    slug: props.slug,
    name: props.name,
    area: props.area,
    city: props.city,
    coverImageUrl: props.coverImageUrl,
    phone: props.phone,
    lat: props.lat,
    lng: props.lng,
    // The admin is standing at the pin, conceptually: there is no "here" to
    // measure from on this screen, so distance and time-to-done are zero rather
    // than an invented number.
    distanceM: 0,
    fromPriceMinor: null,
    ratingAvg: null,
    ratingCount: 0,
    live: props.live,
    timeUntilDoneMin: props.live.waitMin,
  }

  return (
    <div aria-label={t('admin.locationHead')}>
      <SalonMap
        salons={[salon]}
        center={{ lat: props.lat, lng: props.lng }}
        // The marker is already the thing being looked at — tapping it goes
        // nowhere rather than bouncing the admin onto the customer page, which
        // 404s for anything that is not active.
        onSelect={() => {}}
        className="h-72 min-h-0"
      />
    </div>
  )
}

export default AdminSalonMap
