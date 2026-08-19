import { SerialTicket } from '@/components/ticket/SerialTicket'
import { LineSkeleton } from '@/components/common/Skeletons'
import { cn } from '@/lib/utils'

/**
 * The wait board's own skeleton.
 *
 * The shared `ListSkeleton` still draws the pre-v2 row (badge on the right, no
 * cover), so the board keeps its own — a skeleton whose shapes do not match the
 * real row is worse than no skeleton, because the whole page jumps when the data
 * lands. It mirrors `SalonStubRow` exactly, INCLUDING its two layouts: the
 * cover thumbnail becomes a 16:9 banner at `md`, and the wait block carries the
 * same `min-h-[5.75rem] md:min-h-[7.25rem]` floor as the real `WaitBadge`.
 *
 * No hooks and no copy, so it renders from a Server Component (`loading.tsx`)
 * and from the client board alike. `aria-hidden` throughout: the caller owns the
 * live region, so a screen reader hears one thing rather than four.
 */

export function BoardRowSkeleton({
  layout = 'row',
  className,
}: {
  layout?: 'row' | 'card'
  className?: string
}) {
  const isCard = layout === 'card'

  return (
    <SerialTicket variant="stub" className={cn('flex h-full flex-col gap-3', className)}>
      <span
        aria-hidden="true"
        className={cn('flex items-start gap-3', isCard && 'md:flex-col md:gap-2.5')}
      >
        <span
          className={cn(
            'shimmer rounded-ticket block size-16 shrink-0',
            isCard && 'md:rounded-card md:aspect-[16/9] md:h-auto md:w-full',
          )}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
          <LineSkeleton w="62%" h="1.05rem" />
          <LineSkeleton w="44%" />
        </span>
      </span>

      <span aria-hidden="true" className="flex items-center gap-3">
        <span className="shimmer rounded-card block h-[5.75rem] w-[6.75rem] shrink-0 md:h-[7.25rem]" />
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <LineSkeleton w="58%" />
          <LineSkeleton w="40%" />
          <LineSkeleton w="48%" />
        </span>
      </span>

      <span
        aria-hidden="true"
        className="border-line-soft mt-auto flex justify-end gap-2 border-t pt-3"
      >
        <span className="shimmer rounded-card block h-11 w-24" />
        <span className="shimmer rounded-card block h-11 w-28" />
      </span>
    </SerialTicket>
  )
}

export function BoardSkeleton({
  rows = 4,
  layout = 'row',
  className,
}: {
  rows?: number
  layout?: 'row' | 'card'
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'grid grid-cols-1 gap-3',
        // Matches the real board's grid so the skeleton occupies the same
        // columns the salons will — `grid-cols-1` included, so the skeleton
        // cannot be the one grid on the screen that still overflows.
        layout === 'card' && 'md:grid-cols-2 xl:grid-cols-3',
        className,
      )}
    >
      {Array.from({ length: Math.max(1, rows) }, (_, index) => (
        <BoardRowSkeleton key={index} layout={layout} />
      ))}
    </div>
  )
}

export default BoardSkeleton
