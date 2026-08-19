import { lt } from 'drizzle-orm'
import { runHousekeepingForAll } from '@/lib/availability/housekeeping'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'
import { DAY_MS } from '@/lib/utils/time'

/**
 * HOUSEKEEPING ONLY. Nothing the product depends on may live here.
 *
 * Vercel Hobby runs cron at most once a day, fires anywhere inside the
 * scheduled hour, and only in UTC — so a queue that expired at 4 p.m. cannot
 * wait for it. The three rules that actually keep the board honest run lazily
 * on every read instead (lib/availability/housekeeping.ts, called from
 * lib/owner/board.ts and the live path). This route is the belt to that
 * braces: it sweeps salons nobody looked at all day, and it deletes old
 * notifications, which is genuinely once-a-day work.
 *
 * Scheduled by vercel.json as `0 20 * * *` — 02:00 Dhaka.
 */
export const dynamic = 'force-dynamic'

/** Notifications are a 60-day log, not an archive (blueprint §6.7). */
const NOTIFICATION_RETENTION_DAYS = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const provided = request.headers.get('authorization')

  // No secret configured is treated as locked, not as open. A cron endpoint
  // that runs `runHousekeepingForAll` for anyone who finds the URL is a way to
  // rewrite every salon's appointment history from a browser tab.
  if (!secret || provided !== `Bearer ${secret}`) {
    return Response.json({ code: 'UNAUTHORISED' }, { status: 401 })
  }

  const now = new Date()

  try {
    const swept = await runHousekeepingForAll(now)

    const cutoff = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * DAY_MS)
    const deleted = await db
      .delete(notifications)
      .where(lt(notifications.createdAt, cutoff))
      .returning({ id: notifications.id })

    return Response.json({
      ok: true,
      ran: now.toISOString(),
      ...swept,
      notificationsDeleted: deleted.length,
    })
  } catch (error) {
    console.error('[api/cron/housekeeping]', error)
    return Response.json({ code: 'SERVER' }, { status: 500 })
  }
}
