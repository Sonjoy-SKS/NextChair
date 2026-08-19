'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * States what happened and what to do. It does not apologise (design-system
 * v1 §7.4, still binding).
 *
 *   ✗ "Oops! Something went wrong."
 *   ✓ "That slot just got taken. Here's what's still open."
 *
 * The caller supplies the already-translated `title` (what happened) and
 * optional `body` (what to do). The only string this component owns is the
 * retry button's fallback, which comes from the dictionary via useT().
 *
 * ⚠ Public API frozen — `icon | title | body | action | onRetry | retryLabel |
 * className` are used by the wait board, the booking flow and five owner and
 * admin screens. v2 changes the drawing, the surface and the retry affordance,
 * and nothing else.
 */

export type ErrorStateProps = {
  icon?: ReactNode
  /** Already translated. What happened — never an apology. */
  title: string
  /** Already translated. What to do next. */
  body?: string
  /** An extra way out, e.g. "Go to the wait board". */
  action?: ReactNode
  /** Renders a retry button. Label defaults to the dictionary's `action.retry`. */
  onRetry?: () => void
  /** Already translated. Overrides the default retry label. */
  retryLabel?: string
  className?: string
}

/**
 * A torn ticket. The same object as the empty state's, cut in half — which is
 * the difference between "nothing here yet" and "this came back broken",
 * carried by shape rather than by colour alone.
 */
function TornTicket() {
  return (
    <svg
      viewBox="0 0 132 96"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      className="scale-in h-[5.5rem] w-auto"
    >
      <circle cx="66" cy="46" r="40" className="fill-signal-soft" />

      <g transform="rotate(-7 46 52)">
        <path
          d="M26 39a11 11 0 0 1 11-11h27l-4 8 6 7-6 7 5 8-5 7 4 9H37a11 11 0 0 1-11-11Z"
          className="fill-chalk stroke-line"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="43" cy="52" r="4.5" className="fill-signal-soft" />
      </g>

      <g transform="rotate(6 92 46)">
        <path
          d="M69 24h27a11 11 0 0 1 11 11v22a11 11 0 0 1-11 11H69l4-9-5-7 5-8-6-7 6-7Z"
          className="fill-chalk stroke-line"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="78" y="36" width="22" height="7" rx="3.5" className="fill-mirror-deep" />
        <rect x="78" y="49" width="14" height="6" rx="3" className="fill-mirror-deep" />
      </g>
    </svg>
  )
}

export function ErrorState({
  icon,
  title,
  body,
  action,
  onRetry,
  retryLabel,
  className,
}: ErrorStateProps) {
  const t = useT()

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="scale-in flex size-14 items-center justify-center rounded-[var(--radius-card)] border border-signal/25 bg-signal-soft text-signal-ink shadow-[var(--shadow-xs)]"
        >
          {icon}
        </span>
      ) : (
        <TornTicket />
      )}

      <p className="t-h2 max-w-[32ch] text-balance text-ink">{title}</p>

      {body ? <p className="t-body max-w-[38ch] text-pretty text-slate">{body}</p> : null}

      {onRetry || action ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {onRetry ? (
            <Button type="button" variant="secondary" onClick={onRetry}>
              {retryLabel ?? t('action.retry')}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  )
}

export default ErrorState
