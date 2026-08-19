import { SerialTicket } from '@/components/ticket/SerialTicket'
import { cn } from '@/lib/utils'

/**
 * Skeletons, not spinners (quality floor) — the DB scales to zero, so the first
 * request after idle is slow. Each skeleton mirrors the real layout closely
 * enough that nothing shifts when the data lands: same ticket, same wait-block
 * footprint, same button heights.
 *
 * The shimmer comes from `.shimmer` in globals.css and is killed by
 * prefers-reduced-motion. Skeletons carry no copy, so they need no dictionary
 * and no hooks — safe in a Server Component. They are aria-hidden: the caller
 * owns the live region so a screen reader hears one thing, not twenty.
 *
 * ⚠ Public API frozen. `LineSkeleton | SalonRowSkeleton | TicketSkeleton |
 * ChairCardSkeleton | ListSkeleton` and their props are used by eight
 * `loading.tsx` files and the wait board across three other route groups.
 */

/* ── primitive ───────────────────────────────────────────────────────────── */

export type LineSkeletonProps = {
  /** Any CSS width — '60%', '8rem', or a number of px. Defaults to full width. */
  w?: number | string
  /** Any CSS height. Defaults to the body line height. */
  h?: number | string
  className?: string
}

export function LineSkeleton({ w = '100%', h = '0.75rem', className }: LineSkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('shimmer block rounded-[6px]', className)}
      style={{ width: w, height: h }}
    />
  )
}

/* ── a wait-board row ────────────────────────────────────────────────────── */

/**
 * The wait block is the loudest thing on a real row, so it is the loudest thing
 * here too — same 6.5rem × 5.25rem footprint, same `--radius-ticket`. If the
 * skeleton let the text column dictate the height, every row would jump when
 * the numbers arrived.
 */
export function SalonRowSkeleton({ className }: { className?: string }) {
  return (
    <SerialTicket variant="stub" className={cn('flex gap-3', className)}>
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <LineSkeleton w="65%" h="1.05rem" />
        <LineSkeleton w="45%" />
        <span className="flex gap-1.5 pt-0.5">
          <span className="shimmer block h-6 w-20 rounded-[var(--radius-pill)]" />
          <span className="shimmer block h-6 w-16 rounded-[var(--radius-pill)]" />
        </span>
        <span className="shimmer mt-2 block h-11 w-28 rounded-[var(--radius-card)]" />
      </span>
      <span
        aria-hidden="true"
        className="shimmer h-[5.25rem] w-[6.5rem] shrink-0 rounded-[var(--radius-ticket)]"
      />
    </SerialTicket>
  )
}

/* ── the live token screen ───────────────────────────────────────────────── */

export function TicketSkeleton({ className }: { className?: string }) {
  return (
    <SerialTicket variant="full" className={cn('flex flex-col gap-4', className)}>
      <span aria-hidden="true" className="flex flex-col gap-2">
        <LineSkeleton w="55%" h="1.15rem" />
        <LineSkeleton w="30%" h="0.6rem" />
      </span>

      <span
        aria-hidden="true"
        className="shimmer block h-[4.5rem] w-40 rounded-[var(--radius-ticket)]"
      />

      <span aria-hidden="true" className="flex flex-col gap-2">
        <LineSkeleton w="45%" />
        <LineSkeleton w="38%" />
      </span>

      <span aria-hidden="true" className="block h-px w-full bg-line" />

      <span aria-hidden="true" className="flex flex-col gap-2">
        <LineSkeleton w="70%" />
        <LineSkeleton w="52%" />
        <LineSkeleton w="40%" />
      </span>

      <span aria-hidden="true" className="flex gap-2 pt-1">
        <span className="shimmer block h-11 flex-1 rounded-[var(--radius-card)]" />
        <span className="shimmer block h-11 flex-1 rounded-[var(--radius-card)]" />
      </span>
    </SerialTicket>
  )
}

/* ── an owner-board chair ────────────────────────────────────────────────── */

/**
 * Deliberately faint: the owner board is dark, and a full-strength shimmer on
 * `ink` is a strobe. The opacity carries the "still loading" signal instead.
 *
 * ⚠ THE HEIGHT IS THE POINT. `ChairCard` gained a `min-h-[12rem]` floor and
 * `justify-between` so that one Done tap cannot resize a whole grid row while
 * somebody three metres away is reading it. This skeleton has to carry the same
 * floor or the board jumps once, hard, the moment the first poll lands —
 * exactly the shift the floor was added to prevent.
 *
 * Matched to `components/owner/ChairCard.tsx`:
 *   header  24px — the chair-number pill (`text-sm` + `py-0.5`) sets the line
 *   gap     8px  (`gap-2` on the section)
 *   ticket  192px minimum, buttons pinned to the bottom edge
 */
export function ChairCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {/* The real header is a number pill beside the chair name. `h-6` fixes it
          at the pill's own height, so the block above the ticket measures the
          same whether or not the names have arrived. */}
      <span aria-hidden="true" className="flex h-6 items-center gap-2 opacity-25">
        <span className="shimmer rounded-pill block h-5 w-7 shrink-0" />
        <LineSkeleton w="45%" h="1.05rem" />
      </span>

      <SerialTicket
        variant="board"
        className="sheen flex min-h-[12rem] flex-col justify-between gap-3"
      >
        <span aria-hidden="true" className="flex flex-col gap-2 opacity-20">
          <LineSkeleton w="72%" h="1.05rem" />
          <LineSkeleton w="48%" />
        </span>
        <span aria-hidden="true" className="flex gap-3 opacity-20">
          {/* 64px — `size="xl"`, the owner today-board tap target. */}
          <span className="shimmer block h-16 flex-1 rounded-[var(--radius-card)]" />
          <span className="shimmer block h-16 flex-1 rounded-[var(--radius-card)]" />
        </span>
      </SerialTicket>
    </div>
  )
}

/* ── a list of rows ──────────────────────────────────────────────────────── */

export type ListSkeletonProps = {
  rows?: number
  className?: string
}

export function ListSkeleton({ rows = 3, className }: ListSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-3', className)}>
      {Array.from({ length: Math.max(1, rows) }, (_, i) => (
        <SalonRowSkeleton key={i} />
      ))}
    </div>
  )
}
