'use server'

import { revalidatePath } from 'next/cache'
import { and, count, eq } from 'drizzle-orm'
// ⚠ The WRITE side, not the Server Action. `lib/notifications/create.ts` has no
// `'use server'` directive, so naming a recipient is server code only — see the
// note at the top of that file, and CLAUDE.md rule 11.
import { createNotification } from '@/lib/notifications/create'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { salons, session, user, type Role, type SalonStatus } from '@/lib/db/schema'
import { translate, type MessageKey } from '@/lib/i18n'
import { fail, ok, toActionError, type ActionResult } from '@/lib/utils/errors'
import { fieldErrors } from '@/lib/validation/salon'
import {
  rejectSalonSchema,
  salonDecisionSchema,
  setUserRoleSchema,
  suspendSalonSchema,
  userTargetSchema,
  type RejectSalonInput,
  type SalonDecisionInput,
  type SetUserRoleInput,
  type SuspendSalonInput,
  type UserTargetInput,
} from '@/lib/validation/admin'

/**
 * ⚠ SECURITY — read this before adding an action to this file.
 *
 * Every function here opens with `await requireAdmin()`, which reads the role
 * from the SESSION row and throws `AuthzError('FORBIDDEN')` for anyone else. A
 * role, an actor id or a token arriving from the client is not evidence of
 * anything (blueprint §5, CLAUDE.md rule 11), so no signature below takes one.
 * The acting admin is `admin.id`, and it comes from the session.
 *
 * The salon moderation graph:
 *
 *   draft ──owner submits──► pending ──approve──► active ──suspend──► suspended
 *     ▲                         │                   ▲                    │
 *     └──────── reject ─────────┘                   └──── restore ───────┘
 *
 * Every move states its expected `from` status inside the WHERE clause, so two
 * admins clicking at the same moment produce one update and one CONFLICT rather
 * than two updates and a lost decision.
 *
 * The user-management half is narrower than it looks, and deliberately:
 *
 *   · an admin cannot act on their own row       → nobody locks themselves out
 *   · an admin cannot act on another admin's row → admins are a DB-level fact
 *   · `admin` is not an assignable role          → no privilege escalation path
 *   · an owner holding salons cannot be demoted  → see `setUserRole`
 *
 * TODO(phase-5): there is no `banned` column on `user` (it is a Better Auth
 * table and this project does not run the admin plugin), so a durable ban is
 * not implementable without a migration and CLAUDE.md forbids improvising one.
 * `signOutUserEverywhere` is the honest half that today's schema supports.
 */

/* ═══════════════════════════════════════════════════════════════════════
   Salon moderation
   ═══════════════════════════════════════════════════════════════════════ */

type Move = {
  from: SalonStatus
  to: SalonStatus
  /** Plain text stored on the owner's notification row. */
  type: string
  titleKey: MessageKey
  bodyKey: MessageKey
}

const APPROVE: Move = {
  from: 'pending',
  to: 'active',
  type: 'salon.approved',
  titleKey: 'admin.approved',
  bodyKey: 'pub.active',
}

const REJECT: Move = {
  from: 'pending',
  to: 'draft',
  type: 'salon.rejected',
  titleKey: 'admin.rejectedTitle',
  bodyKey: 'pub.draft',
}

const SUSPEND: Move = {
  from: 'active',
  to: 'suspended',
  type: 'salon.suspended',
  titleKey: 'admin.suspended',
  bodyKey: 'pub.suspended',
}

const RESTORE: Move = {
  from: 'suspended',
  to: 'active',
  type: 'salon.restored',
  titleKey: 'admin.approved',
  bodyKey: 'pub.active',
}

/** `notifications.body` is capped at 500 by its own schema; stay well inside it. */
const BODY_MAX = 480

async function moveSalon(
  salonId: string,
  move: Move,
  reason: string | null,
): Promise<ActionResult<{ status: SalonStatus }>> {
  const [row] = await db
    .update(salons)
    .set({ status: move.to, updatedAt: new Date() })
    .where(and(eq(salons.id, salonId), eq(salons.status, move.from)))
    .returning({
      id: salons.id,
      slug: salons.slug,
      name: salons.name,
      ownerId: salons.ownerId,
      status: salons.status,
    })

  if (!row) {
    // Either the salon is gone or somebody already moved it. Either way the
    // admin's list is out of date, which is what `err.conflict` says.
    return fail('CONFLICT', 'err.conflict')
  }

  // The owner hears about it in the app. Stored as plain text at write time —
  // English, because we do not know which language the owner reads and a stored
  // string is never re-translated later.
  const base = `${row.name} — ${translate('en', move.bodyKey)}`
  const body = reason
    ? `${base} ${translate('en', 'admin.reasonPrefix', { reason })}`.slice(0, BODY_MAX)
    : base.slice(0, BODY_MAX)

  await createNotification({
    userId: row.ownerId,
    type: move.type,
    title: translate('en', move.titleKey),
    body,
    data: { salonId: row.id, salonSlug: row.slug, reason },
  })

  revalidatePath('/admin/salons')
  revalidatePath(`/admin/salons/${row.id}`)
  revalidatePath('/home')
  revalidatePath(`/salon/${row.slug}`)
  revalidatePath('/dashboard/settings')
  return ok({ status: row.status })
}

/** pending → active. The salon becomes visible on the wait board. */
export async function approveSalon(
  input: SalonDecisionInput,
): Promise<ActionResult<{ status: SalonStatus }>> {
  try {
    await requireAdmin()
    const parsed = salonDecisionSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    return await moveSalon(parsed.data.salonId, APPROVE, null)
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * pending → draft. The submission was not good enough to publish.
 *
 * This is the missing third option: before it existed an admin looking at an
 * incomplete salon could only approve it or leave it in the queue forever. The
 * reason is REQUIRED because it is the only thing the owner receives — a salon
 * that quietly reverts to draft teaches nobody anything.
 */
export async function rejectSalon(
  input: RejectSalonInput,
): Promise<ActionResult<{ status: SalonStatus }>> {
  try {
    await requireAdmin()
    const parsed = rejectSalonSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'admin.reasonRequired', fieldErrors(parsed.error))
    return await moveSalon(parsed.data.salonId, REJECT, parsed.data.reason)
  } catch (error) {
    return toActionError(error)
  }
}

/** active → suspended. Customers stop seeing it; its history stays intact. */
export async function suspendSalon(
  input: SuspendSalonInput,
): Promise<ActionResult<{ status: SalonStatus }>> {
  try {
    await requireAdmin()
    const parsed = suspendSalonSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    return await moveSalon(parsed.data.salonId, SUSPEND, parsed.data.reason)
  } catch (error) {
    return toActionError(error)
  }
}

/** suspended → active. */
export async function restoreSalon(
  input: SalonDecisionInput,
): Promise<ActionResult<{ status: SalonStatus }>> {
  try {
    await requireAdmin()
    const parsed = salonDecisionSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))
    return await moveSalon(parsed.data.salonId, RESTORE, null)
  } catch (error) {
    return toActionError(error)
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   User management
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Reads the target row and applies the three rules that protect the panel from
 * itself. Returns a ready-made `ActionErr` when the target is off limits, so
 * every caller enforces the same boundary in one line.
 */
async function loadModerationTarget(
  actingAdminId: string,
  targetId: string,
): Promise<
  | { ok: true; target: { id: string; name: string; role: Role } }
  | ReturnType<typeof fail>
> {
  // Rule 1: never yourself. Demoting or signing out the last admin is exactly
  // how everybody loses access to the panel, and it is one mis-click away.
  if (targetId === actingAdminId) return fail('FORBIDDEN', 'admin.selfLocked')

  const [target] = await db
    .select({ id: user.id, name: user.name, role: user.role })
    .from(user)
    .where(eq(user.id, targetId))
    .limit(1)

  if (!target) return fail('NOT_FOUND', 'err.notFound')

  // Rule 2: admin rows are read-only from the browser, in BOTH directions. An
  // admin who can demote another admin can lock out everyone but themselves,
  // which is the same failure as rule 1 with an extra step.
  if (target.role === 'admin') return fail('FORBIDDEN', 'admin.adminLocked')

  return { ok: true, target }
}

/**
 * customer ↔ owner. Nothing else.
 *
 * `admin` is not in `ASSIGNABLE_ROLES`, so the schema rejects it before this
 * function runs — creating an admin stays a database operation.
 *
 * **Demoting an owner who still holds salons is refused**, and the reason is
 * not tidiness. `requireSalonOwner` authorises on `salons.ownerId`, not on the
 * role, so a demoted "customer" would still be able to drive every owner
 * Server Action for their shop while the dashboard redirected them away from
 * the UI for it. That half-state — no interface, full authority — is worse
 * than either end. The admin is told to suspend the salon first, which is the
 * lever that actually takes the shop off the board.
 */
export async function setUserRole(
  input: SetUserRoleInput,
): Promise<ActionResult<{ role: Role }>> {
  try {
    const admin = await requireAdmin()

    const parsed = setUserRoleSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'admin.adminLocked', fieldErrors(parsed.error))

    const found = await loadModerationTarget(admin.id, parsed.data.userId)
    if (!found.ok) return found
    const { target } = found

    // Already there. Idempotent rather than a confusing CONFLICT.
    if (target.role === parsed.data.role) return ok({ role: target.role })

    if (parsed.data.role === 'customer') {
      const [owned] = await db
        .select({ n: count() })
        .from(salons)
        .where(eq(salons.ownerId, target.id))
      if ((owned?.n ?? 0) > 0) return fail('CONFLICT', 'admin.ownsSalons')
    }

    // Optimistic concurrency, same as the salon moves: the role we read is part
    // of the WHERE, so two admins deciding at once produce one write.
    const [row] = await db
      .update(user)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(and(eq(user.id, target.id), eq(user.role, target.role)))
      .returning({ id: user.id, role: user.role })

    if (!row) return fail('CONFLICT', 'err.conflict')

    await createNotification({
      userId: row.id,
      type: 'account.role',
      title: translate('en', 'admin.roleChangedTitle'),
      body: translate(
        'en',
        row.role === 'owner' ? 'admin.makeOwnerBody' : 'admin.makeCustomerBody',
      ),
    })

    revalidatePath('/admin/users')
    revalidatePath('/profile')
    return ok({ role: row.role })
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * Deletes every session row for one user: they are signed out on every device.
 *
 * ⚠ This is NOT a ban. They can sign in again immediately, and Better Auth's
 * cookie cache (5 minutes, see lib/auth/auth.ts) means an already-issued
 * session can survive for up to that long before the next lookup misses. It is
 * the strongest lever the current schema supports — `user` has no `banned`
 * column, and adding one is a migration, which CLAUDE.md says to ask about
 * rather than improvise.
 */
export async function signOutUserEverywhere(
  input: UserTargetInput,
): Promise<ActionResult<{ count: number }>> {
  try {
    const admin = await requireAdmin()

    const parsed = userTargetSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation', fieldErrors(parsed.error))

    const found = await loadModerationTarget(admin.id, parsed.data.userId)
    if (!found.ok) return found

    const removed = await db
      .delete(session)
      .where(eq(session.userId, found.target.id))
      .returning({ id: session.id })

    revalidatePath('/admin/users')
    return ok({ count: removed.length })
  } catch (error) {
    return toActionError(error)
  }
}
