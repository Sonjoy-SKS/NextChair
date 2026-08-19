import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A label + value pair for meta rows: distance, price, chairs open.
 *
 * Only one thing on a screen is allowed to shout and it is never this — the
 * label is `.t-meta`, and numerals get `.t-num` so a live value keeps tabular
 * figures and the row does not jitter on the 20 s poll.
 *
 * v2 gives it an actual chip: a hairline capsule on a raised surface. Bare
 * inline text next to a `.ticket` row read as a caption that had lost its
 * container; a chip reads as a fact you could tap even when you can't.
 *
 * Strings arrive already translated. No hooks — safe in a Server Component.
 * ⚠ Public API frozen: `label | value | icon | tone | numeric | className`.
 */

export type StatChipProps = {
  /** Already translated. Optional — some chips are a bare value. */
  label?: string
  /** Already localised (digits included). */
  value: ReactNode
  icon?: ReactNode
  /** `dark` is for the owner board, which sits on ink. */
  tone?: 'light' | 'dark'
  /**
   * Render the value in the token face with tabular figures.
   * Defaults to true when `value` is a number.
   */
  numeric?: boolean
  className?: string
}

export function StatChip({
  label,
  value,
  icon,
  tone = 'light',
  numeric,
  className,
}: StatChipProps) {
  const isNumeric = numeric ?? typeof value === 'number'
  const dark = tone === 'dark'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 whitespace-nowrap',
        dark
          ? 'border-chalk/[0.12] bg-chalk/[0.08]'
          : 'border-line bg-chalk shadow-[var(--shadow-xs)]',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            'flex shrink-0 items-center [&_svg]:size-3.5',
            dark ? 'text-mirror' : 'text-slate',
          )}
        >
          {icon}
        </span>
      ) : null}

      {label ? (
        <span className={cn('t-meta', dark ? 'text-mirror' : 'text-slate')}>{label}</span>
      ) : null}

      <span
        className={cn(
          't-meta font-semibold',
          isNumeric && 't-num',
          dark ? 'text-chalk' : 'text-ink',
        )}
        data-live
      >
        {value}
      </span>
    </span>
  )
}

export default StatChip
