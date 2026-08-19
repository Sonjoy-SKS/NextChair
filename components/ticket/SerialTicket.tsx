import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The signature component (design-system §4). One component, three variants.
 *
 *   stub  → a row on the wait board / in a list
 *   full  → the customer's live token screen (/serial/[id])
 *   board → the owner's torn-off counterpart, dark
 *
 * The perforated edge comes from `.ticket::before` in globals.css — a real CSS
 * edge, never an image, and never re-implemented inline. `variant="board"`
 * inverts it so the owner's half reads as the physical counterpart of the
 * customer's stub. That relationship is the one thing users should remember.
 *
 * No hooks — safe to render from a Server Component.
 */

export type SerialTicketVariant = 'stub' | 'full' | 'board'

export type SerialTicketProps = {
  variant: SerialTicketVariant
  children: ReactNode
  /** Adds `.ticket-turn` — the only 2px border in the app (§5.4). */
  isYourTurn?: boolean
  className?: string
  as?: 'div' | 'li' | 'article'
}

/**
 * `.ticket` owns `padding-left` (the perforation gutter) and, being unlayered
 * CSS, wins over Tailwind utilities. Only the other three sides are set here so
 * the gutter is never accidentally collapsed.
 */
const PADDING: Record<SerialTicketVariant, string> = {
  stub: 'py-3 pr-3',
  full: 'py-6 pr-5',
  board: 'py-4 pr-4',
}

export function SerialTicket({
  variant,
  children,
  isYourTurn = false,
  className,
  as: Tag = 'div',
}: SerialTicketProps) {
  return (
    <Tag
      data-variant={variant}
      className={cn(
        'ticket',
        PADDING[variant],
        variant === 'board' && 'ticket-board',
        isYourTurn && 'ticket-turn',
        className,
      )}
    >
      {children}
    </Tag>
  )
}

export default SerialTicket
