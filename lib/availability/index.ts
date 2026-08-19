/**
 * The availability engine — blueprint §6.
 *
 * `slots`, `live` and their types are PURE: they never read the clock and never
 * read the database, so importing them from a component costs nothing. `nearby`
 * and `housekeeping` DO touch the database (server-only), which is why they are
 * re-exported from the bottom of this file rather than mixed in above.
 */

export * from './types'
export * from './constants'
export { getSlots, isOccupying, OCCUPYING_STATUSES, subtractIntervals } from './slots'
export type { GetSlotsInput } from './slots'
export { getLiveStatus } from './live'
export type { GetLiveStatusInput } from './live'
export {
  blockedIntervalsFor,
  chairWindow,
  firstFreeStart,
  isChairFreeFor,
  planWalkIn,
  PLACEMENT_HORIZON_MIN,
  resolveOpenWindow,
} from './placement'
export type {
  OpenWindow,
  PlacementAppointment,
  WalkInPlacement,
} from './placement'

// Server-only from here down: these open a database connection on import.
export { findNearbySalons, rankNearby } from './nearby'
export type { FindNearbySalonsInput } from './nearby'
export {
  runLazyHousekeeping,
  runLazyHousekeepingForSalons,
  runHousekeepingForAll,
} from './housekeeping'
export type { HousekeepingResult } from './housekeeping'
