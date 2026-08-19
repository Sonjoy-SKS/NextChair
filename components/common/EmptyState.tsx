import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Illustration + ONE fact + ONE action (design-system v1 §7.5, still binding).
 * Empty screens are invitations, never dead ends — so `action` is where the
 * next step lives, and there is only ever one of it.
 *
 * Every string arrives already translated from the caller: this component owns
 * no copy of its own. No hooks — safe in a Server Component.
 *
 * ⚠ Public API frozen. `icon | title | body | action | className` are used by
 * eleven call sites across the customer, owner and admin screens. v2 only
 * changes what an absent `icon` looks like: instead of nothing, you get the
 * house illustration below — a blank ticket waiting to be torn off, which is
 * the literal picture of "nothing here yet".
 */

export type EmptyStateProps = {
  icon?: ReactNode
  /** Already translated. The one fact. */
  title: string
  /** Already translated. Optional second line, kept short. */
  body?: string
  /** The one next step — usually a Button or a Link. */
  action?: ReactNode
  className?: string
}

/**
 * A blank ticket, drawn in tokens rather than shipped as an image file — it
 * costs no request, it recolours with the palette, and it stays crisp on the
 * cheap 1.5× screens this product is read on.
 */
function BlankTicket() {
  return (
    <svg
      viewBox="0 0 132 96"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      className="scale-in h-[5.5rem] w-auto"
    >
      <circle cx="66" cy="46" r="40" className="fill-enamel-soft" />
      <circle cx="98" cy="24" r="9" className="fill-violet-soft" />

      <g transform="rotate(-4 66 50)">
        <rect
          x="26"
          y="28"
          width="80"
          height="48"
          rx="11"
          className="fill-chalk stroke-line"
          strokeWidth="1.5"
        />
        {/* the perforation — the same idea as `.ticket::before`, at drawing scale */}
        <line
          x1="43"
          y1="34"
          x2="43"
          y2="70"
          className="stroke-line"
          strokeWidth="1.5"
          strokeDasharray="2 5"
          strokeLinecap="round"
        />
        <rect x="52" y="38" width="44" height="9" rx="4.5" className="fill-mirror-deep" />
        <rect x="52" y="53" width="27" height="7" rx="3.5" className="fill-mirror-deep" />
        <circle cx="34.5" cy="52" r="4.5" className="fill-enamel-soft" />
      </g>
    </svg>
  )
}

export function EmptyState({ icon, title, body, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-12 text-center',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="scale-in flex size-14 items-center justify-center rounded-[var(--radius-card)] border border-line bg-mirror-deep text-slate shadow-[var(--shadow-xs)]"
        >
          {icon}
        </span>
      ) : (
        <BlankTicket />
      )}

      <p className="t-h2 max-w-[32ch] text-balance text-ink">{title}</p>

      {body ? <p className="t-body max-w-[38ch] text-pretty text-slate">{body}</p> : null}

      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  )
}

export default EmptyState
