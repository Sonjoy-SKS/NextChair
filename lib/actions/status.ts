import type { AppointmentStatus } from '@/lib/db/schema'
import { AuthzError } from '@/lib/utils/errors'

export type Actor = 'customer' | 'salon' | 'system'

/**
 * The status machine (blueprint §6.6), in ONE place.
 *
 *                     ┌──────────── cancelled_by_customer  (customer, ≥60 min before)
 * pending ──accept──► confirmed ──start──► in_progress ──done──► completed
 *    │                    │                                 └──► no_show (salon)
 *    └──reject──► cancelled_by_salon ◄──cancel── (salon, before in_progress)
 *
 * Scattering these checks across route handlers is how a booking ends up
 * completed twice, or started after it was cancelled. An illegal transition is
 * a 409, never a silent no-op.
 */
const TRANSITIONS: Record<AppointmentStatus, Partial<Record<AppointmentStatus, Actor[]>>> = {
  pending: {
    confirmed: ['salon'],
    cancelled_by_salon: ['salon', 'system'],
    cancelled_by_customer: ['customer'],
    in_progress: ['salon'],
  },
  confirmed: {
    in_progress: ['salon'],
    cancelled_by_salon: ['salon'],
    cancelled_by_customer: ['customer'],
    no_show: ['salon', 'system'],
  },
  in_progress: {
    completed: ['salon', 'system'],
    // A customer who walked out mid-cut is still a no-show for the shop's totals.
    no_show: ['salon'],
  },
  completed: {},
  cancelled_by_customer: {},
  cancelled_by_salon: {},
  no_show: {},
}

export function canTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
  actor: Actor,
): boolean {
  return TRANSITIONS[from][to]?.includes(actor) ?? false
}

export class IllegalTransitionError extends Error {
  constructor(
    readonly from: AppointmentStatus,
    readonly to: AppointmentStatus,
    readonly actor: Actor,
  ) {
    super(`Illegal transition: ${from} → ${to} by ${actor}`)
    this.name = 'IllegalTransitionError'
  }
}

/** Every status write in the app goes through this. No ad-hoc status updates. */
export function assertTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
  actor: Actor,
): void {
  if (!canTransition(from, to, actor)) {
    throw new IllegalTransitionError(from, to, actor)
  }
}

export const TERMINAL_STATUSES: AppointmentStatus[] = [
  'completed',
  'cancelled_by_customer',
  'cancelled_by_salon',
  'no_show',
]

export function isTerminal(status: AppointmentStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

/** Re-exported so actions can catch both authz and transition failures in one place. */
export { AuthzError }
