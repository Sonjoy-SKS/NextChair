import { toBnDigits, type Locale } from '@/lib/i18n'

export type LatLng = { lat: number; lng: number }

const EARTH_RADIUS_M = 6371008.8

/**
 * Great-circle distance in metres.
 *
 * ⚠ Coordinate order is the single biggest source of bugs in any geo feature.
 * Everywhere in this codebase a point is `{ lat, lng }`. Leaflet also uses
 * [lat, lng]. It is the SQL side that wants them the other way round — see the
 * comment in lib/availability/nearby.ts.
 */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Metres under 1 km, one decimal km above. Never "0.4 km" — design-system §5.1.
 */
export function formatDistance(meters: number, locale: Locale = 'en'): string {
  if (meters < 1000) {
    const rounded = meters < 100 ? Math.round(meters / 10) * 10 : Math.round(meters / 50) * 50
    const value = String(Math.max(10, rounded))
    return locale === 'bn' ? `${toBnDigits(value)} মিটার` : `${value} m`
  }
  const km = (meters / 1000).toFixed(1)
  return locale === 'bn' ? `${toBnDigits(km)} কিমি` : `${km} km`
}

export function isValidLatLng(point: Partial<LatLng>): point is LatLng {
  return (
    typeof point.lat === 'number' &&
    typeof point.lng === 'number' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  )
}
