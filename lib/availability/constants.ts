/** blueprint §6.1 */

/** A chair with an appointment starting inside this window counts as busy. */
export const FREE_HORIZON_MIN = 20

export const DEFAULT_RADIUS_M = 3000
export const MAX_RADIUS_M = 15000
export const MIN_RADIUS_M = 500

/** ~4.2 km/h. Used for "time until you are done", not for navigation. */
export const WALK_SPEED_M_PER_MIN = 70

/** An `in_progress` row older than this was forgotten; auto-complete it on read. */
export const STALE_IN_PROGRESS_MIN = 180

/** No owner action for this long and we stop showing a live number (§6.3). */
export const STALE_ACTIVITY_MIN = 90

/** A `confirmed` row this far past its end that never started is a no-show. */
export const NO_SHOW_GRACE_MIN = 30

/** Customers can cancel up to this many minutes before the start time. */
export const CUSTOMER_CANCEL_LEAD_MIN = 60

/** Walk-ins and bookings inside this window count toward `queueLength`. */
export const QUEUE_HORIZON_MIN = 60

/** Slot grid is generated this many days ahead. */
export const BOOKING_HORIZON_DAYS = 7
