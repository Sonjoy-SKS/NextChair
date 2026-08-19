'use client'

import { MapContainer, Marker, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MAP_ATTRIBUTION, MAP_TILE_URL } from '@/lib/constants'

/**
 * The salon page's little "where is it" map, in its own module so that ALL of
 * it — react-leaflet, leaflet, and leaflet's stylesheet — lands in the lazy
 * chunk.
 *
 * It used to be declared inline inside `SalonTabs`, which meant the JS was lazy
 * but `import 'leaflet/dist/leaflet.css'` sat at the top of a component that IS
 * in the first paint: the CSS shipped on every salon page whether or not
 * anybody opened the Map tab. A separate module keeps the whole thing behind
 * the `dynamic(..., { ssr: false })` boundary, which is also what stops leaflet
 * touching `window` during SSR (trap §11.7).
 */

export type SalonMiniMapProps = {
  lat: number
  lng: number
  name: string
}

/*
 * A div icon rather than Leaflet's default PNG marker: no asset path to get
 * wrong, and the pin is painted in enamel like everything else.
 */
const icon = L.divIcon({
  className: '',
  html: '<span style="display:block;width:16px;height:16px;border-radius:999px;background:var(--color-enamel);border:2px solid var(--color-chalk)"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
})

export default function SalonMiniMap({ lat, lng, name }: SalonMiniMapProps) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={16}
      scrollWheelZoom={false}
      style={{ height: '14rem', width: '100%' }}
      className="rounded-card border-line border"
    >
      <TileLayer url={MAP_TILE_URL} attribution={MAP_ATTRIBUTION} />
      <Marker position={[lat, lng]} icon={icon} title={name} />
    </MapContainer>
  )
}
