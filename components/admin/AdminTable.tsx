import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The back-office table.
 *
 * Admin is the one desktop-first surface in this product — moderation is done
 * sitting down, on a wide screen — and a stack of cards is the wrong shape for
 * it. A card asks you to read one row at a time; a table lets you run your eye
 * down a single column and find the shop with no chairs. So from `xl` up the
 * lists are a real `<table>` with aligned columns and tabular figures, and
 * below that they collapse to the cards, which are the right shape for 360px.
 *
 * No hooks and no dictionary of its own — every label arrives already
 * translated — so these render inside a Server Component or a client list
 * equally well.
 *
 * The sort heads are plain links. Sorting is in the URL, which means the state
 * is shareable, Back undoes it, and the whole thing keeps working with a dead
 * JS bundle.
 */

/* ── shell ──────────────────────────────────────────────────────────────── */

export function AdminTable({
  label,
  children,
  className,
}: {
  /** Already translated. Names the table for a screen reader. */
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    // The tile clips the corners; the inner wrapper is the only thing allowed
    // to scroll sideways, so a wide table never pushes the page off-screen.
    <div className={cn('bento', className)}>
      <div className="overflow-x-auto">
        {/*
         * `table-fixed` on purpose. Auto layout lets one long shop name widen a
         * column and knock every other column out of alignment down the page,
         * which is the exact thing a table is here to prevent — and it is what
         * makes `truncate` on a cell actually truncate.
         */}
        <table
          aria-label={label}
          className="w-full min-w-[56rem] table-fixed border-collapse text-left"
        >
          {children}
        </table>
      </div>
    </div>
  )
}

export function AdminTHead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-line bg-mirror border-b">
      <tr>{children}</tr>
    </thead>
  )
}

export function AdminTBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>
}

export function AdminTR({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <tr
      className={cn(
        'border-line hover:bg-mirror/70 border-b transition-colors duration-[var(--duration-fast)] last:border-b-0',
        className,
      )}
    >
      {children}
    </tr>
  )
}

const ALIGN = {
  start: 'text-left',
  end: 'text-right',
  center: 'text-center',
} as const

export type Align = keyof typeof ALIGN

/* ── heads ──────────────────────────────────────────────────────────────── */

export function AdminTH({
  children,
  align = 'start',
  width,
  className,
}: {
  children: ReactNode
  align?: Align
  /** Percentage of the table width. `table-fixed` needs these to add up to 100. */
  width?: string
  className?: string
}) {
  return (
    <th
      scope="col"
      style={width ? { width } : undefined}
      className={cn('t-print text-slate px-4 py-3 font-semibold', ALIGN[align], className)}
    >
      {children}
    </th>
  )
}

export type SortState = 'none' | 'asc' | 'desc'

/**
 * A column head you can sort by.
 *
 * `aria-sort` is on the `<th>` rather than the link, which is where a screen
 * reader looks for it, and the arrow is a shape cue so the sorted column is
 * still obvious when the tint has washed out in daylight.
 */
export function AdminSortTH({
  label,
  href,
  state,
  hint,
  align = 'start',
  width,
  className,
}: {
  /** Already translated. */
  label: string
  href: string
  state: SortState
  /** Already translated. What activating the link will do, for a screen reader. */
  hint: string
  align?: Align
  /** Percentage of the table width. `table-fixed` needs these to add up to 100. */
  width?: string
  className?: string
}) {
  const Icon = state === 'asc' ? ArrowUp : state === 'desc' ? ArrowDown : ChevronsUpDown
  const active = state !== 'none'

  return (
    <th
      scope="col"
      style={width ? { width } : undefined}
      aria-sort={state === 'asc' ? 'ascending' : state === 'desc' ? 'descending' : 'none'}
      className={cn('t-print px-1 py-1 font-semibold', ALIGN[align], className)}
    >
      <Link
        href={href}
        title={hint}
        className={cn(
          // 44px tall so the head is a real tap target on a hybrid laptop.
          'hover:bg-mirror-deep inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-field)] px-3 py-2 transition-colors duration-[var(--duration-fast)]',
          active ? 'text-ink' : 'text-slate hover:text-ink',
          align === 'end' && 'flex-row-reverse',
        )}
      >
        <span>{label}</span>
        <Icon
          aria-hidden
          className={cn('size-3.5 shrink-0', active ? 'text-enamel' : 'text-slate')}
        />
        <span className="sr-only">{hint}</span>
      </Link>
    </th>
  )
}

/* ── cells ──────────────────────────────────────────────────────────────── */

export function AdminTD({
  children,
  align = 'start',
  numeric = false,
  className,
}: {
  children: ReactNode
  align?: Align
  /** Tabular figures, so a column of counts lines up digit for digit. */
  numeric?: boolean
  className?: string
}) {
  return (
    <td
      className={cn(
        't-body text-ink px-4 py-3 align-middle',
        ALIGN[align],
        numeric && 't-num',
        className,
      )}
    >
      {children}
    </td>
  )
}
