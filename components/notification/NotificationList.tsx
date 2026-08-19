'use client'

import Link from 'next/link'
import { useState, useTransition, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { Bell, Check } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/common/EmptyState'
import { markAllRead, markRead } from '@/lib/actions/notification'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Newest first, plainest thing on the screen.
 *
 * `title` and `body` arrive as the plain text that was stored when the
 * notification was written, and are rendered exactly as they are — re-running a
 * stored string through the dictionary would let a later copy edit rewrite what
 * somebody was actually told.
 *
 * Unread is not a colour: an unread row carries a filled dot, a heavier title
 * and an enamel rail down its left edge.
 *
 * ⚠ ONE TAP. An unread row with a destination is a `Link` that also clears the
 * dot on the way out. It used to be a `<button>` that only marked it read, so
 * "your booking is confirmed" needed a second tap to actually reach the ticket —
 * every deep link in the product was one tap short.
 */

export type NotificationItem = {
  id: string
  /** Stored plain text. Not a dictionary key. */
  title: string
  body: string | null
  /** Already localised age stamp, e.g. `2h` / `২ঘ`. Computed on the server. */
  ago: string
  read: boolean
  /** Where this notification points, if anywhere. */
  href?: string
}

/**
 * The entrance is CSS (`.rise`), not `<Stagger>`, because this list is rendered
 * on the SERVER: a JS stagger ships `opacity: 0` in the HTML, so a hydration
 * that never arrives leaves a blank feed. A keyframe runs without React (v2 §5).
 *
 * The delay is capped at eight steps — beyond that a row lands so late it reads
 * as broken rather than dealt.
 */
const STAGGER_STEP_MS = 60
const STAGGER_CAP = 8

function riseDelay(index: number): CSSProperties {
  return {
    '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
  } as CSSProperties
}

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const { t, n } = useLocale()
  const [pending, startTransition] = useTransition()
  // Optimistic: the server revalidates the page, but the dot should go out on
  // the tap, not one round trip later.
  const [clearedIds, setClearedIds] = useState<ReadonlySet<string>>(new Set())

  const isRead = (item: NotificationItem) => item.read || clearedIds.has(item.id)
  const unreadCount = items.filter((item) => !isRead(item)).length

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Bell className="size-5" aria-hidden="true" />}
        title={t('notif.empty')}
        action={
          <Link href="/home" className={buttonVariants({ variant: 'primary' })}>
            {t('bookings.emptyAction')}
          </Link>
        }
      />
    )
  }

  /**
   * Fire-and-forget: a row that also navigates must not wait on the round trip,
   * and it must not be swallowed because some other row's transition is still
   * in flight — which is what the old `if (pending) return` did.
   */
  function clearOne(id: string) {
    if (clearedIds.has(id)) return
    setClearedIds((previous) => new Set(previous).add(id))
    startTransition(async () => {
      const result = await markRead(id)
      if (!result.ok) {
        setClearedIds((previous) => {
          const next = new Set(previous)
          next.delete(id)
          return next
        })
        toast.error(t(result.message))
      }
    })
  }

  function clearAll() {
    if (pending) return
    const previouslyUnread = items.filter((item) => !isRead(item)).map((item) => item.id)
    setClearedIds((previous) => new Set([...previous, ...previouslyUnread]))
    startTransition(async () => {
      const result = await markAllRead()
      if (!result.ok) {
        setClearedIds(new Set())
        toast.error(t(result.message))
      }
    })
  }

  const rowClass =
    'relative flex w-full min-h-14 items-start gap-3 py-3 pr-4 pl-5 text-left transition-colors duration-150'

  /**
   * Two columns from `lg`: the feed keeps a readable measure on the left, and
   * the state of the feed — how many are unread, the one action that changes
   * that, and what this screen is for — moves into a pinned column on the
   * right. A 1400px-wide list of two-line rows is not a feed, it is a spreadsheet.
   */
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="flex min-w-0 flex-col gap-3">
        {unreadCount > 0 ? (
          <div className="flex justify-end lg:hidden">
            <Button variant="ghost" size="sm" disabled={pending} onClick={clearAll}>
              <Check aria-hidden />
              {t('notif.markAllRead')}
            </Button>
          </div>
        ) : null}

        <ul className="bento divide-line divide-y">
          {items.map((item, index) => {
            const read = isRead(item)

            const inner = (
              <>
                {/* The unread rail: a shape, at the edge, not a tinted row. */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'bg-enamel absolute inset-y-2 left-2 w-1 rounded-pill transition-opacity duration-150',
                    read ? 'opacity-0' : 'opacity-100',
                  )}
                />

                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span
                      className={cn(
                        't-body min-w-0 break-words',
                        read ? 'text-slate' : 'text-ink font-medium',
                      )}
                    >
                      {item.title}
                    </span>
                    <span className="t-meta text-slate shrink-0" data-live>
                      {item.ago}
                    </span>
                  </span>
                  {item.body ? (
                    <span className="t-meta text-slate break-words">{item.body}</span>
                  ) : null}
                </span>
              </>
            )

            const control = item.href ? (
              // One tap: navigate AND clear.
              <Link
                href={item.href}
                onClick={() => {
                  if (!read) clearOne(item.id)
                }}
                className={cn(rowClass, 'hover:bg-mirror')}
              >
                {inner}
              </Link>
            ) : read ? (
              <div className={rowClass}>{inner}</div>
            ) : (
              <button
                type="button"
                onClick={() => clearOne(item.id)}
                className={cn(rowClass, 'hover:bg-mirror')}
              >
                {inner}
              </button>
            )

            return (
              <li key={item.id} className="rise" style={riseDelay(index)}>
                {control}
              </li>
            )
          })}
        </ul>
      </div>

      <aside className="hidden lg:sticky lg:top-8 lg:flex lg:flex-col lg:gap-3">
        <div className="bento flex flex-col items-start gap-3 p-5">
          <p className="t-print text-slate">{t('notif.title')}</p>
          <p className="t-h2 text-ink" data-live>
            {unreadCount > 0
              ? t('cust.alertsUnread', { n: n(unreadCount) })
              : t('cust.alertsAllRead')}
          </p>
          {unreadCount > 0 ? (
            <Button variant="secondary" disabled={pending} onClick={clearAll}>
              <Check aria-hidden />
              {t('notif.markAllRead')}
            </Button>
          ) : null}
        </div>

        <div className="bento flex flex-col gap-1.5 p-5">
          <p className="t-print text-slate">{t('cust.alertsAboutTitle')}</p>
          <p className="t-meta text-slate">{t('cust.alertsAboutBody')}</p>
        </div>
      </aside>
    </div>
  )
}

export default NotificationList
