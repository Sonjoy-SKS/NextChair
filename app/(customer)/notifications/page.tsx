import { Suspense } from 'react'
import type { Metadata } from 'next'
import { desc, eq } from 'drizzle-orm'
import {
  NotificationList,
  type NotificationItem,
} from '@/components/notification/NotificationList'
import { LineSkeleton } from '@/components/common/Skeletons'
import { ErrorState } from '@/components/common/ErrorState'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'
import { getLocaleAndT } from '@/lib/i18n/server'
import { translate, type Locale, type MessageKey } from '@/lib/i18n'
import { en } from '@/lib/i18n/en'
import { formatAgo } from '@/lib/utils/time'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLocaleAndT()
  return { title: t('notif.title') }
}

/** Read state changes on every visit, so this is never a cached page. */
export const dynamic = 'force-dynamic'

/** Enough to scroll; older rows are pruned by the daily housekeeping cron. */
const PAGE_SIZE = 50

export default async function NotificationsPage() {
  const { t } = await getLocaleAndT()

  return (
    <div className="rise flex flex-col gap-4 py-4 lg:gap-6 lg:pt-8 lg:pb-4">
      <div className="flex flex-col gap-1">
        <h1 className="t-h1 text-ink">{t('notif.title')}</h1>
        <p className="t-meta text-slate">{t('notif.lead')}</p>
      </div>

      <Suspense fallback={<NotificationsSkeleton />}>
        <Feed />
      </Suspense>
    </div>
  )
}

async function Feed() {
  const user = await requireUser()
  const { locale, t } = await getLocaleAndT()

  let items: NotificationItem[]
  try {
    const now = new Date()
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(PAGE_SIZE)

    items = rows.map((row) => ({
      id: row.id,
      // The writer stored English text AND the dictionary keys that produced it
      // (lib/notifications/create.ts): the event fires on the owner's tap, where
      // the recipient's language is not knowable. Re-rendering from the keys is
      // what makes a Bangla customer read Bangla. The stored string is the
      // fallback for rows written before the keys existed, or whose key has
      // since been removed — so history is never lost, only re-voiced.
      title: localised(row.data, 'titleKey', row.title, locale),
      body: localised(row.data, 'bodyKey', row.body, locale),
      // Localised here rather than in the client, so the age stamp cannot
      // disagree between the server render and the hydration.
      ago: formatAgo(row.createdAt, now, locale),
      read: row.readAt !== null,
      href: hrefFor(row.data),
    }))
  } catch (error) {
    console.error('[notifications]', error)
    return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />
  }

  return <NotificationList items={items} />
}

/**
 * Re-render a stored notification from the dictionary key kept beside it.
 *
 * `data` is free-form jsonb, so nothing in it is trusted: the key must be a
 * string AND still exist in the dictionary. A key that was deleted in a later
 * release falls back to the stored text rather than rendering `notify.foo.title`
 * at the user.
 */
function localised(
  data: Record<string, string | number | null> | null,
  field: 'titleKey' | 'bodyKey',
  stored: string | null,
  locale: Locale,
): string {
  const key = data?.[field]
  if (typeof key !== 'string' || !(key in en)) return stored ?? ''

  const salon = data?.salonName
  const serial = data?.serial
  return translate(locale, key as MessageKey, {
    ...(typeof salon === 'string' ? { salon } : {}),
    ...(typeof serial === 'number' || typeof serial === 'string' ? { serial } : {}),
  })
}

/** `data` is free-form jsonb, so every field is checked before it becomes a URL. */
function hrefFor(data: Record<string, string | number | null> | null): string | undefined {
  if (!data) return undefined
  const appointmentId = data.appointmentId
  if (typeof appointmentId === 'string' && appointmentId.length > 0) {
    return `/serial/${appointmentId}`
  }
  const salonSlug = data.salonSlug
  if (typeof salonSlug === 'string' && salonSlug.length > 0) {
    return `/salon/${salonSlug}`
  }
  return undefined
}

/** Two columns from `lg`, exactly like the loaded feed, so nothing reflows. */
function NotificationsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_19rem]"
    >
      <div className="bento divide-line flex min-w-0 flex-col divide-y">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex min-h-14 items-start gap-3 py-3 pr-4 pl-5">
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <LineSkeleton w="60%" h="0.95rem" />
              <LineSkeleton w="80%" />
            </span>
          </div>
        ))}
      </div>

      <div className="hidden lg:flex lg:flex-col lg:gap-3">
        <div className="bento flex flex-col gap-3 p-5">
          <LineSkeleton w="6rem" h="0.7rem" />
          <LineSkeleton w="9rem" h="1.15rem" />
        </div>
        <div className="bento flex flex-col gap-2 p-5">
          <LineSkeleton w="7rem" h="0.7rem" />
          <LineSkeleton w="100%" />
          <LineSkeleton w="85%" />
        </div>
      </div>
    </div>
  )
}
