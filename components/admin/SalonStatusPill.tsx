import { CircleCheck, CircleDashed, CircleSlash, Clock } from 'lucide-react'
import type { SalonStatus } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * Status is never colour alone (design-system v2 §0.3): every pill carries a
 * fill, a word and a shape. A cracked screen in direct sunlight still resolves
 * "waiting" from the clock face when the amber has washed out completely.
 *
 * No hooks and no dictionary of its own — `label` arrives already translated —
 * so the same component renders inside a Server Component page header and
 * inside a client list row.
 */

const TONE: Record<SalonStatus, { className: string; Icon: typeof Clock }> = {
  draft: {
    className: 'border-line border-dashed bg-mirror text-slate',
    Icon: CircleDashed,
  },
  pending: {
    className: 'bg-amber-soft text-amber-ink border-amber/40',
    Icon: Clock,
  },
  active: {
    className: 'bg-enamel-soft text-enamel-ink border-enamel/30',
    Icon: CircleCheck,
  },
  suspended: {
    className: 'bg-signal-soft text-signal-ink border-signal/30',
    Icon: CircleSlash,
  },
}

export function SalonStatusPill({
  status,
  label,
  className,
}: {
  status: SalonStatus
  /** Already translated. */
  label: string
  className?: string
}) {
  const { className: tone, Icon } = TONE[status]

  return (
    <span
      className={cn(
        't-meta inline-flex w-fit shrink-0 items-center gap-1.5 rounded-pill border px-2.5 py-1',
        tone,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  )
}

export default SalonStatusPill
