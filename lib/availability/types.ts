/**
 * Shared shapes for the availability engine. Kept in their own module so UI can
 * import the types without pulling in the engine (or the DB) at runtime.
 */

export type WaitConfidence = 'live' | 'stale'

/** The number on the wait board. One function produces it, one shape (blueprint §6.3). */
export type LiveStatus = {
  isOpen: boolean
  totalChairs: number
  freeChairs: number
  /** 0 when freeChairs > 0. */
  waitMin: number
  nowServingSerial: number | null
  /** Waiting walk-ins + confirmed appointments in the next hour. */
  queueLength: number
  /** 'stale' when the owner has not touched the app in STALE_ACTIVITY_MIN. */
  confidence: WaitConfidence
  /** ISO string of the owner's last Start/Done, or null if they never acted. */
  lastActivityAt: string | null
}

/** A bookable time, grouped by instant. The customer picks a time; we pick the chair. */
export type Slot = {
  /** ISO instant, UTC. */
  time: string
  /** Every chair that could take this slot. Never empty. */
  staffIds: string[]
}

export type SlotDay = {
  /** Salon-local calendar date, `YYYY-MM-DD`. */
  localDate: string
  slots: Slot[]
  /** True when the salon is shut on this weekday, so the UI can say so precisely. */
  isClosed: boolean
}

/** Half-open interval [start, end) in epoch milliseconds. */
export type Interval = { start: number; end: number }

/** The engine never reads the DB. Callers load these and hand them over. */
export type StaffInput = {
  id: string
  name: string
  isActive: boolean
}

export type HoursInput = {
  weekday: number
  /** `HH:MM`, salon-local wall clock. */
  opensAt: string
  closesAt: string
  isClosed: boolean
}

export type StaffHoursInput = {
  staffId: string
  weekday: number
  startsAt: string
  endsAt: string
}

export type BlockInput = {
  /** null = the whole salon is blocked. */
  staffId: string | null
  startsAt: Date
  endsAt: Date
}

export type AppointmentInput = {
  id: string
  staffId: string
  status: string
  kind: 'booking' | 'walkin'
  serial: number
  startsAt: Date
  endsAt: Date
  startedAt: Date | null
  completedAt: Date | null
  /** Sum of the item duration snapshots — what the shop said it would take. */
  expectedMin: number
}

export type SalonInput = {
  id: string
  timezone: string
  isOpenNow: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}

export type NearbySalon = {
  id: string
  slug: string
  name: string
  area: string | null
  city: string | null
  coverImageUrl: string | null
  phone: string | null
  lat: number
  lng: number
  distanceM: number
  /** Cheapest active service, minor units. null when the salon lists none. */
  fromPriceMinor: number | null
  ratingAvg: number | null
  ratingCount: number
  live: LiveStatus
  /** distance/WALK_SPEED + live.waitMin — what the customer actually cares about. */
  timeUntilDoneMin: number
}

export type NearbySort = 'soonest' | 'nearest' | 'cheapest'
