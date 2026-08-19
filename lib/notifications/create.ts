/**
 * The notification WRITE side.
 *
 * ⚠ This module has no `'use server'` directive, and that is the entire point.
 * `createNotification` used to live in `lib/actions/notification.ts`, which made
 * it a callable Server Action endpoint that took `userId` straight from its
 * input with no guard — anyone who could POST an action id could write arbitrary
 * rows into any stranger's notification feed (a phishing surface, and unbounded
 * table growth). That is CLAUDE.md rule 11: never read a `userId` from client
 * input for authorisation. The recipient is now chosen by server code only,
 * because there is no wire protocol that reaches this file.
 *
 * There is deliberately no `import 'server-only'` here even though it would say
 * the same thing louder: `server-only` is not a real package in this repo (Next
 * aliases the bare specifier at build time), so importing it would break
 * `vitest`, which resolves through Vite. The module imports `@/lib/db`, which
 * imports `node:fs`, so a client component that reached for this file would fail
 * the build anyway.
 *
 * Titles and bodies are stored as PLAIN TEXT in English at creation time, AND
 * the dictionary keys that produced them are stored beside them in `data`. The
 * reader prefers the keys — so a Bangla customer reads Bangla — and falls back
 * to the stored string when a key is missing or has since been deleted. The
 * stored text is never rewritten, so history stays exactly what it was; the
 * keys only change what language it is shown in.
 *
 * TODO(phase-5): email through Resend hangs off `createNotification` as a
 * fire-and-forget side effect keyed on `type`, so the in-app row stays the
 * source of truth and a failed send never fails a booking.
 */

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'
import { translate, type MessageKey } from '@/lib/i18n'
import { fail, ok, toActionError, type ActionResult } from '@/lib/utils/errors'

const createSchema = z.object({
  /** Better Auth ids are opaque text, not uuids. */
  userId: z.string().min(1),
  type: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  body: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => (value ? value : undefined)),
  data: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
})

export type CreateNotificationInput = z.input<typeof createSchema>

/**
 * Insert one row. Callers are server code that already knows who the recipient
 * is — an owner whose salon was approved, the customer on an appointment.
 */
export async function createNotification(
  input: CreateNotificationInput,
): Promise<ActionResult<{ notificationId: string }>> {
  try {
    const parsed = createSchema.safeParse(input)
    if (!parsed.success) return fail('VALIDATION', 'err.validation')

    const [row] = await db
      .insert(notifications)
      .values({
        userId: parsed.data.userId,
        type: parsed.data.type,
        title: parsed.data.title,
        body: parsed.data.body ?? null,
        data: parsed.data.data ?? null,
      })
      .returning({ id: notifications.id })

    revalidatePath('/notifications')
    return ok({ notificationId: row.id })
  } catch (error) {
    return toActionError(error)
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   Producers — the events a customer actually wants to hear about
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The four moments worth a notification. Anything else is noise, and a feed
 * nobody reads is worse than no feed: the one time it matters — "your chair is
 * ready" — it has to be believed.
 */
export type AppointmentNotice =
  | 'confirmed'
  | 'rejected'
  | 'cancelledBySalon'
  | 'yourTurn'

const NOTICES: Record<
  AppointmentNotice,
  { type: string; titleKey: MessageKey; bodyKey: MessageKey }
> = {
  confirmed: {
    type: 'booking.confirmed',
    titleKey: 'notify.confirmed.title',
    bodyKey: 'notify.confirmed.body',
  },
  rejected: {
    type: 'booking.rejected',
    titleKey: 'notify.rejected.title',
    bodyKey: 'notify.rejected.body',
  },
  cancelledBySalon: {
    type: 'booking.cancelledBySalon',
    titleKey: 'notify.cancelled.title',
    bodyKey: 'notify.cancelled.body',
  },
  yourTurn: {
    type: 'queue.yourTurn',
    titleKey: 'notify.yourTurn.title',
    bodyKey: 'notify.yourTurn.body',
  },
}

export type AppointmentNoticeContext = {
  /** null for a walk-in the owner typed in by name — nobody to notify. */
  customerId: string | null
  salonId: string
  salonName: string
  salonSlug?: string | null
  appointmentId: string
  serial: number
}

/**
 * Fire a notification for an appointment event. NEVER throws and never rejects.
 *
 * A notification is a courtesy; the booking is the product. If the insert fails
 * — a dropped connection, a deleted account — the customer must still have their
 * chair. That is why this is called AFTER the transaction commits and why the
 * failure is swallowed with a log line rather than propagated.
 */
export async function notifyAppointment(
  notice: AppointmentNotice,
  ctx: AppointmentNoticeContext,
): Promise<void> {
  if (!ctx.customerId) return

  const { type, titleKey, bodyKey } = NOTICES[notice]
  const params = { salon: ctx.salonName, serial: ctx.serial }

  try {
    const result = await createNotification({
      userId: ctx.customerId,
      type,
      // English is the STORED fallback, not the delivered language. See the note
      // on `titleKey`/`bodyKey` below.
      title: translate('en', titleKey, params),
      body: translate('en', bodyKey, params),
      data: {
        appointmentId: ctx.appointmentId,
        salonId: ctx.salonId,
        salonSlug: ctx.salonSlug ?? null,
        serial: ctx.serial,
        /**
         * The dictionary keys that PRODUCED the stored text, plus the one
         * parameter that is not already on this row.
         *
         * The writer cannot know what language to use: it runs when the owner
         * taps Done, and the recipient's locale lives in a cookie in a browser
         * that is not here. Storing the keys alongside the rendered English
         * lets the reader translate at render time instead — so a Bangla
         * customer sees Bangla, and the stored string remains the fallback for
         * any row written before this existed or whose key has since been
         * removed. That keeps the "never re-translate a stored string" rule
         * intact where it matters: history is never rewritten, because the
         * fallback text is still exactly what was written at the time.
         */
        titleKey,
        bodyKey,
        salonName: ctx.salonName,
      },
    })
    if (!result.ok) console.error('[notify]', notice, result.code)
  } catch (error) {
    console.error('[notify]', notice, error)
  }
}
