export const APP_NAME = 'NextChair'
export const APP_TAGLINE_KEY = 'marketing.tagline'

/** Default salon timezone. Every salon row carries its own. */
export const DEFAULT_TIMEZONE = 'Asia/Dhaka'

/** Where the seeded salons cluster, and where the map opens if we have no fix. */
export const SEED_CENTER = {
  lat: Number(process.env.NEXT_PUBLIC_SEED_CENTER_LAT ?? 23.8103),
  lng: Number(process.env.NEXT_PUBLIC_SEED_CENTER_LNG ?? 90.4125),
}

export const MAP_TILE_URL =
  process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

export const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** Poll intervals, ms. Honest about being approximate — see blueprint §2. */
export const POLL_LIVE_MS = 20_000
export const POLL_OWNER_MS = 10_000
