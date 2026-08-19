import type { Role, SalonStatus } from '@/lib/db/schema'
import type { MessageKey } from '@/lib/i18n'

/**
 * One map from a database enum to a dictionary key, imported by everything that
 * has to name a status — the pill, the filter chips, the detail header, the
 * user rows. Duplicating this is how a screen ends up calling `suspended`
 * "Suspended" in one place and "Off" in another.
 *
 * Plain data, no hooks, no `'use client'`: server and client both import it.
 */

export const STATUS_LABEL_KEY: Record<SalonStatus, MessageKey> = {
  draft: 'admin.statusDraft',
  pending: 'admin.statusPending',
  active: 'admin.statusActive',
  suspended: 'admin.statusSuspended',
}

/** The owner-facing one-liner for each status — "can customers see me?" */
export const STATUS_NOTE_KEY: Record<SalonStatus, MessageKey> = {
  draft: 'pub.draft',
  pending: 'pub.pending',
  active: 'pub.active',
  suspended: 'pub.suspended',
}

export const ROLE_LABEL_KEY: Record<Role, MessageKey> = {
  customer: 'profile.roleCustomer',
  owner: 'profile.roleOwner',
  admin: 'profile.roleAdmin',
}
