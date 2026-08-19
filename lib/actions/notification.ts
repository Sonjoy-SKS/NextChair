'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { requireUserAction } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'
import { fail, ok, toActionError, type ActionResult } from '@/lib/utils/errors'

/**
 * In-app notifications — the READ side, and only the read side.
 *
 * ⚠ Everything exported from a `'use server'` module is a public endpoint. So
 * the only things here are the two actions a signed-in user invokes about their
 * OWN feed, and neither takes a user id: an id in the input is just a string
 * somebody typed. The writer lives in `lib/notifications/create.ts`, which is a
 * plain module with no directive and therefore no wire protocol.
 *
 * Email through Resend is listed as OPTIONAL in blueprint §2 and there is no
 * `RESEND_API_KEY` in this environment, so nothing here sends mail and the
 * dependency is deliberately not installed.
 *
 * Titles and bodies are stored as PLAIN TEXT, written at creation time by
 * whichever action fired them. The list renders them as-is and never tries to
 * re-translate a stored string — a dictionary key that changed meaning would
 * silently rewrite history otherwise.
 */

const idSchema = z.uuid()

/**
 * Marks every unread row for the SESSION user as read.
 *
 * There is no user id in the signature on purpose: an id in the input is just a
 * string somebody typed, and this action would otherwise be a one-line way to
 * clear a stranger's notifications.
 */
export async function markAllRead(): Promise<ActionResult<{ count: number }>> {
  try {
    const user = await requireUserAction()

    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
      .returning({ id: notifications.id })

    revalidatePath('/notifications')
    revalidatePath('/profile')
    return ok({ count: updated.length })
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * Marks ONE notification read.
 *
 * The ownership check is part of the WHERE clause rather than a SELECT followed
 * by an UPDATE — there is no window in between for the row to change hands, and
 * "not yours" and "does not exist" give the same answer, so the id space cannot
 * be probed. Zero rows affected is a 403.
 */
export async function markRead(id: string): Promise<ActionResult> {
  try {
    const user = await requireUserAction()

    const parsed = idSchema.safeParse(id)
    if (!parsed.success) return fail('VALIDATION', 'err.validation')

    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(eq(notifications.id, parsed.data), eq(notifications.userId, user.id)),
      )
      .returning({ id: notifications.id })

    if (updated.length === 0) return fail('FORBIDDEN', 'err.forbidden')

    revalidatePath('/notifications')
    revalidatePath('/profile')
    return ok()
  } catch (error) {
    return toActionError(error)
  }
}
