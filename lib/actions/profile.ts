'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { and, eq, gt, inArray, ne, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth/auth'
import { requireUserAction } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  appointments,
  OCCUPYING_STATUSES,
  salons,
  session,
  user as userTable,
} from '@/lib/db/schema'
import type { MessageKey } from '@/lib/i18n'
import { AuthzError, fail, ok, toActionError, type ActionResult } from '@/lib/utils/errors'
import { fieldErrors } from '@/lib/validation/salon'
import {
  changePasswordSchema,
  deleteAccountSchema,
  profileSchema,
  sessionTargetSchema,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type ProfileInput,
  type SessionTargetInput,
} from '@/lib/validation/profile'

/**
 * ⚠ SECURITY — read this before adding an action to this file.
 *
 * There is no user id in any input here, and there never will be. The row that
 * gets written is the one behind the session cookie; an id in the body is just
 * a string somebody typed (blueprint §5, CLAUDE.md rule 11). The one id a
 * caller may name is a SESSION id, and every statement that uses one also
 * matches on `session.user_id = <session user>`, so naming somebody else's
 * session deletes nothing.
 *
 * Passwords go through Better Auth's own API. This file never touches the
 * `account` table: the hash algorithm, its parameters and the rehash-on-verify
 * path all belong to the library, and reimplementing any of them here would be
 * the single worst bug in the project.
 */

/* ═══════════════════════════════════════════════════════════════════════
   Shared
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * The live session row, not the cached copy.
 *
 * `lib/auth/auth.ts` runs a 5-minute cookie cache, which is right for reads and
 * wrong here: every action below decides which session ROWS to delete, so it
 * needs the id of the row that actually exists right now. A stale cached id
 * would make "sign out everywhere else" sign this device out too.
 */
async function currentSession(): Promise<{ userId: string; sessionId: string }> {
  const result = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  })
  if (!result) throw new AuthzError('UNAUTHORISED')
  return { userId: result.user.id, sessionId: result.session.id }
}

/** Every session for this user except the one making the request. */
async function deleteOtherSessions(): Promise<number> {
  const { userId, sessionId } = await currentSession()
  const removed = await db
    .delete(session)
    .where(and(eq(session.userId, userId), ne(session.id, sessionId)))
    .returning({ id: session.id })
  return removed.length
}

/**
 * Better Auth throws an `APIError` carrying `{ body: { code } }`. A raw library
 * string must never reach the screen — it is English-only and written for a
 * developer — so the codes we can act on become dictionary keys and everything
 * else is re-thrown for `toActionError` to log as a genuine fault.
 */
function passwordErrorFor(
  error: unknown,
): { field: 'currentPassword' | 'newPassword' | '_'; key: MessageKey } | null {
  if (typeof error !== 'object' || error === null) return null
  const body = (error as { body?: { code?: unknown } }).body
  const code = typeof body?.code === 'string' ? body.code : ''

  if (code === 'INVALID_PASSWORD') return { field: 'currentPassword', key: 'profile.pwWrong' }
  if (code === 'PASSWORD_TOO_SHORT' || code === 'PASSWORD_TOO_LONG') {
    return { field: 'newPassword', key: 'auth.weakPassword' }
  }
  if (code === 'CREDENTIAL_ACCOUNT_NOT_FOUND') {
    return { field: '_', key: 'profile.pwNoCredential' }
  }
  if (code === 'SESSION_EXPIRED' || code === 'SESSION_NOT_FRESH') {
    return { field: '_', key: 'err.unauthorised' }
  }
  return null
}

/* ═══════════════════════════════════════════════════════════════════════
   Identity
   ═══════════════════════════════════════════════════════════════════════ */

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  try {
    // Proves there is a session before anything else runs. The id it returns is
    // the only id this action will ever write to.
    await requireUserAction()

    const parsed = profileSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))

    // Better Auth owns the user row and the session's cached copy of it, so the
    // write goes through its server API rather than straight to the table —
    // otherwise the header would keep showing the old name until the session
    // cookie cache expired.
    await auth.api.updateUser({
      headers: await headers(),
      body: { name: parsed.data.name, phone: parsed.data.phone },
    })

    revalidatePath('/profile')
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   Password
   ═══════════════════════════════════════════════════════════════════════ */

export async function changePassword(
  input: ChangePasswordInput,
): Promise<ActionResult<{ signedOut: number }>> {
  try {
    await requireUserAction()

    const parsed = changePasswordSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))

    try {
      await auth.api.changePassword({
        headers: await headers(),
        body: {
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
          /**
           * ⚠ Deliberately false even when the customer ticked the box.
           *
           * Better Auth's own `revokeOtherSessions` deletes THIS session too,
           * mints a replacement and writes the new cookie through its own
           * response — which a Server Action never sends, because this app
           * does not run the `nextCookies()` plugin (auth traffic goes through
           * the route handler instead). The customer would be signed out on the
           * device they were standing at. The sweep below removes exactly the
           * other rows and leaves this session's cookie valid.
           */
          revokeOtherSessions: false,
        },
      })
    } catch (error) {
      const mapped = passwordErrorFor(error)
      if (!mapped) throw error
      return fail(
        mapped.key === 'err.unauthorised' ? 'UNAUTHORISED' : 'VALIDATION',
        mapped.key,
        mapped.field === '_' ? undefined : { [mapped.field]: mapped.key },
      )
    }

    const signedOut = parsed.data.signOutOthers ? await deleteOtherSessions() : 0

    revalidatePath('/profile')
    return ok({ signedOut })
  } catch (error) {
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   Sessions
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Sign out every other device, keeping this one.
 *
 * ⚠ Honest limit, and the UI says so: an already-issued session survives for up
 * to the cookie-cache window (5 minutes, lib/auth/auth.ts) before the next
 * lookup misses. This is the same lever `signOutUserEverywhere` gives an admin,
 * pointed at the caller's own account.
 */
export async function signOutOtherDevices(): Promise<ActionResult<{ count: number }>> {
  try {
    await requireUserAction()
    const count = await deleteOtherSessions()
    revalidatePath('/profile')
    return ok({ count })
  } catch (error) {
    return toActionError(error)
  }
}

/** Sign one named device out. Never this one — that is what Log out is for. */
export async function signOutDevice(
  input: SessionTargetInput,
): Promise<ActionResult<{ count: number }>> {
  try {
    await requireUserAction()

    const parsed = sessionTargetSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.notFound', fieldErrors(parsed.error))

    const { userId, sessionId } = await currentSession()
    if (parsed.data.sessionId === sessionId) {
      return fail('VALIDATION', 'profile.deviceIsThisOne')
    }

    // ⚠ The user id in the WHERE comes from the session, not the input. Without
    // it this endpoint would sign any account in the system out of any device.
    const removed = await db
      .delete(session)
      .where(and(eq(session.id, parsed.data.sessionId), eq(session.userId, userId)))
      .returning({ id: session.id })

    if (removed.length === 0) return fail('NOT_FOUND', 'err.notFound')

    revalidatePath('/profile')
    return ok({ count: removed.length })
  } catch (error) {
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   Deletion
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Delete the account for good.
 *
 * WHY A HARD DELETE IS SAFE HERE, and what survives it:
 *
 *   · `appointments.customer_id`  ON DELETE **SET NULL**
 *   · `reviews.customer_id`       ON DELETE **SET NULL**
 *   · `session` / `account` / `notifications`  ON DELETE cascade
 *
 * `appointments.customer_name` and `customer_phone` are SNAPSHOTS taken at
 * booking time, and `appointment_items` snapshots the name, price and duration
 * of every service. So the salon's own record of a visit — its date, serial,
 * services, prices and totals — stands exactly as it was. Nothing recomputes,
 * no total moves, and `appointments_salon_date_serial_uq` is untouched. That is
 * precisely what those snapshot columns are for (blueprint §4.2), so
 * anonymise-and-keep-the-row would be a second, weaker copy of a guarantee the
 * schema already makes.
 *
 * TWO REFUSALS, both of which would otherwise destroy somebody else's data:
 *
 *   1. `salons.owner_id` CASCADES. Deleting an owner deletes the shop, its
 *      staff, its services and every appointment ever taken there — including
 *      other people's. An account holding a salon is never deleted from here.
 *   2. A chair being held right now. Vanishing mid-queue leaves the shop with a
 *      serial it cannot call and a number it cannot ring. Cancel first.
 */
export async function deleteAccount(input: DeleteAccountInput): Promise<ActionResult> {
  try {
    const me = await requireUserAction()

    const parsed = deleteAccountSchema.safeParse(input)
    if (!parsed.success) {
      return fail('VALIDATION', 'profile.deleteMismatch', {
        confirmEmail: 'profile.deleteMismatch',
      })
    }

    // Compared against the SESSION's email. The typed value is a confirmation,
    // never an identifier.
    if (parsed.data.confirmEmail !== me.email.trim().toLowerCase()) {
      return fail('VALIDATION', 'profile.deleteMismatch', {
        confirmEmail: 'profile.deleteMismatch',
      })
    }

    const [owned] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(salons)
      .where(eq(salons.ownerId, me.id))
    if ((owned?.n ?? 0) > 0) return fail('CONFLICT', 'profile.deleteBlockedOwner')

    const [live] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.customerId, me.id),
          inArray(appointments.status, [...OCCUPYING_STATUSES]),
          // The DB's clock, not the caller's: a phone with a wrong date must
          // not be able to talk its way past this.
          gt(appointments.endsAt, sql`now()`),
        ),
      )
    if ((live?.n ?? 0) > 0) return fail('CONFLICT', 'profile.deleteBlockedUpcoming')

    // One statement. Postgres runs every referential action above in the same
    // transaction, so there is no window where the sessions are gone and the
    // user row is still there.
    await db.delete(userTable).where(eq(userTable.id, me.id))

    revalidatePath('/profile')
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}
