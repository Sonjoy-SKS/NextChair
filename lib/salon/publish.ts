import 'server-only'
import { and, count, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { salonHours, services, staff, type Salon, type SalonStatus } from '@/lib/db/schema'
import type { MessageKey } from '@/lib/i18n'

/**
 * A salon cannot go live without: ≥1 active service, ≥1 active chair, hours set,
 * and a pin on the map.
 *
 * This module is the ONE place that decides that. `PublishChecklist` renders it
 * as a task list — what is missing, with a link to fix each one, never as an
 * error — and `submitForReview` re-runs the exact same function server-side
 * before it writes the status. A client-side checklist is UX, not a gate.
 */

export type PublishCheckKey = 'service' | 'staff' | 'hours' | 'pin'

export type PublishCheck = {
  key: PublishCheckKey
  done: boolean
  /** Dictionary key describing the task, e.g. `pub.service`. */
  messageKey: MessageKey
  /** Where the owner goes to do it. */
  href: string
}

export type PublishState = {
  status: SalonStatus
  checks: PublishCheck[]
  missing: PublishCheckKey[]
  /** True when every check passes. Not the same as "already live". */
  ready: boolean
  /** True when the owner can act on the submit button at all. */
  canSubmit: boolean
  /**
   * The honest one-line answer to "can customers see me?", resolved here so the
   * client component never has to import from this server-only module.
   */
  statusMessageKey: MessageKey
}

/** The counts the checklist is computed from. Kept separate so it stays pure. */
export type PublishFacts = {
  hasPin: boolean
  activeServices: number
  activeChairs: number
  /** Days of the week the shop is not marked closed. */
  openDays: number
}

const TASKS: ReadonlyArray<{
  key: PublishCheckKey
  messageKey: MessageKey
  href: string
  passes: (facts: PublishFacts) => boolean
}> = [
  {
    key: 'service',
    messageKey: 'pub.service',
    href: '/dashboard/services',
    passes: (f) => f.activeServices > 0,
  },
  {
    key: 'staff',
    messageKey: 'pub.staff',
    href: '/dashboard/staff',
    passes: (f) => f.activeChairs > 0,
  },
  {
    key: 'hours',
    messageKey: 'pub.hours',
    href: '/dashboard/hours',
    passes: (f) => f.openDays > 0,
  },
  {
    key: 'pin',
    messageKey: 'pub.pin',
    href: '/dashboard/settings#location',
    passes: (f) => f.hasPin,
  },
]

/** Pure — takes facts, returns the checklist. Testable without a database. */
export function evaluatePublish(status: SalonStatus, facts: PublishFacts): PublishState {
  const checks = TASKS.map<PublishCheck>((task) => ({
    key: task.key,
    messageKey: task.messageKey,
    href: task.href,
    done: task.passes(facts),
  }))
  const missing = checks.filter((check) => !check.done).map((check) => check.key)
  const ready = missing.length === 0
  return {
    status,
    checks,
    missing,
    ready,
    // 'pending' is already in the queue and 'active'/'suspended' are the
    // admin's call — only a draft has a button to press.
    canSubmit: ready && status === 'draft',
    statusMessageKey: statusMessageKey(status),
  }
}

/** Reads the four counts and evaluates. Used by the settings page and the action. */
export async function getPublishState(salon: Salon): Promise<PublishState> {
  const [serviceRows, chairRows, hourRows] = await Promise.all([
    db
      .select({ n: count() })
      .from(services)
      .where(and(eq(services.salonId, salon.id), eq(services.isActive, true))),
    db
      .select({ n: count() })
      .from(staff)
      .where(and(eq(staff.salonId, salon.id), eq(staff.isActive, true))),
    db
      .select({ n: count() })
      .from(salonHours)
      .where(and(eq(salonHours.salonId, salon.id), eq(salonHours.isClosed, false))),
  ])

  return evaluatePublish(salon.status, {
    // A pin is two columns. Both must be there — a half-set point puts the
    // salon at 0°N 0°E, in the Gulf of Guinea.
    hasPin: salon.lat !== null && salon.lng !== null,
    activeServices: serviceRows[0]?.n ?? 0,
    activeChairs: chairRows[0]?.n ?? 0,
    openDays: hourRows[0]?.n ?? 0,
  })
}

/** The honest one-line answer to "can customers see me?" */
export function statusMessageKey(status: SalonStatus): MessageKey {
  switch (status) {
    case 'active':
      return 'pub.active'
    case 'pending':
      return 'pub.pending'
    case 'suspended':
      return 'pub.suspended'
    default:
      return 'pub.draft'
  }
}
