'use client'

import { useEffect, useState } from 'react'
import { CountUp, useReducedMotion } from '@/components/motion'
import { SerialTicket } from '@/components/ticket/SerialTicket'
import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * The hero's centrepiece: the wait board, moving.
 *
 * The thesis has to survive the first screen — NextChair is a live wait-time
 * board first and a booking app second (blueprint §1) — and a screenshot cannot
 * carry that. So the numbers actually tick and the now-serving serial actually
 * flips, using the same `SerialTicket` and the same `.flip` keyframes the real
 * product uses.
 *
 * ⚠ HONESTY. Blueprint §11.10: a marketing page showing a live-looking wait
 * time next to a real salon's name is precisely the lie this product exists to
 * avoid. So the rows carry no shop name at all — only a shop type and a
 * distance — the panel is labelled as an example, and the footnote says the
 * numbers belong to no real shop. If you ever add a name here, you have turned
 * the product's argument against itself.
 *
 * Everything is driven off one pure `advance()` step, so the sequence is
 * deterministic: the server and the first client render agree, and nothing here
 * calls `Math.random()` or `new Date()`.
 */

const TICK_MS = 2600

type Row = {
  /** Shop type and distance. Never a name — see the note above. */
  label: Extract<MessageKey, 'mk.demoRow1' | 'mk.demoRow2' | 'mk.demoRow3'>
  /** Minutes until this row's next free chair. 0 means free right now. */
  wait: number
  /** How many ticks this row has been free. Resets it back into a queue. */
  freeFor: number
  chairsFree: number
  chairsTotal: number
  waiting: number
  /** Where the row restarts once its free spell ends. */
  resetTo: number
}

type Board = {
  tick: number
  serial: number
  /** The serial we are flipping away from, or null on the very first frame. */
  fromSerial: number | null
  rows: Row[]
}

const INITIAL: Board = {
  tick: 0,
  serial: 42,
  fromSerial: null,
  rows: [
    { label: 'mk.demoRow1', wait: 0, freeFor: 0, chairsFree: 2, chairsTotal: 3, waiting: 0, resetTo: 15 },
    { label: 'mk.demoRow2', wait: 12, freeFor: 0, chairsFree: 0, chairsTotal: 4, waiting: 3, resetTo: 25 },
    { label: 'mk.demoRow3', wait: 35, freeFor: 0, chairsFree: 0, chairsTotal: 2, waiting: 5, resetTo: 40 },
  ],
}

/** One step of the board. Pure, so the whole demo is one readable function. */
function advance(board: Board): Board {
  const tick = board.tick + 1
  // The serial moves every other step: a chair that turned over every 2.6 s
  // would be a claim nobody would believe.
  const serialMoves = tick % 2 === 0

  return {
    tick,
    serial: serialMoves ? board.serial + 1 : board.serial,
    fromSerial: serialMoves ? board.serial : board.fromSerial,
    rows: board.rows.map((row) => {
      if (row.wait > 0) {
        const wait = Math.max(0, row.wait - 4)
        return {
          ...row,
          wait,
          waiting: wait === 0 ? 0 : Math.max(0, row.waiting - (tick % 3 === 0 ? 1 : 0)),
          chairsFree: wait === 0 ? 1 : 0,
          freeFor: 0,
        }
      }
      // Free — but a free chair fills up again, which is the point of the board.
      if (row.freeFor < 2) {
        return { ...row, freeFor: row.freeFor + 1 }
      }
      return {
        ...row,
        wait: row.resetTo,
        freeFor: 0,
        chairsFree: 0,
        waiting: Math.max(1, Math.round(row.resetTo / 8)),
      }
    }),
  }
}

export function LiveBoardDemo({ className }: { className?: string }) {
  const { t, n } = useLocale()
  const reduced = useReducedMotion()
  const [board, setBoard] = useState<Board>(INITIAL)

  useEffect(() => {
    // Reduced motion freezes the board on its first frame. The numbers are
    // still there and still readable; they just stop moving on their own.
    if (reduced) return
    const id = window.setInterval(() => setBoard(advance), TICK_MS)
    return () => window.clearInterval(id)
  }, [reduced])

  return (
    <div
      className={cn(
        'glass rounded-[var(--radius-tile)] p-3 shadow-[var(--shadow-lg)] sm:p-4',
        className,
      )}
    >
      {/* ── the label that keeps this honest ─────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3">
        <span className="t-print text-slate">{t('mk.demoEyebrow')}</span>
        <span className="inline-flex items-center gap-1.5">
          {/* `.pulse-live` is already switched off by the reduced-motion block
              in globals.css, so it must NOT be branched on in JS: reading the
              media query during render is what causes a hydration mismatch. */}
          <span
            aria-hidden="true"
            className="pulse-live block size-2 rounded-[var(--radius-pill)] bg-enamel"
          />
          <span className="t-print text-enamel-ink">{t('mk.demoLive')}</span>
        </span>
      </div>

      {/* ── now serving, on the owner's dark counterpart ─────────────── */}
      <SerialTicket variant="board" className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="t-print text-enamel-lift">{t('ticket.nowServing')}</span>
          <span className="t-meta text-mirror/70">{t('mk.demoServingLabel')}</span>
        </span>
        <FlipSerial
          from={board.fromSerial === null ? null : n(board.fromSerial)}
          to={n(board.serial)}
          animate={!reduced}
        />
      </SerialTicket>

      {/* ── the board itself ─────────────────────────────────────────── */}
      <ul className="mt-3 flex flex-col gap-2.5">
        {board.rows.map((row) => (
          <li key={row.label}>
            <DemoRow row={row} />
          </li>
        ))}
      </ul>

      <p className="t-meta px-1 pt-3 text-slate">{t('mk.demoNote')}</p>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   One row
   ──────────────────────────────────────────────────────────────────────── */

function DemoRow({ row }: { row: Row }) {
  const { t, n } = useLocale()
  const free = row.wait === 0

  return (
    <SerialTicket variant="stub" className="flex items-center gap-3">
      <span
        className={cn(
          'flex min-h-[4.75rem] w-[5.5rem] shrink-0 flex-col items-center justify-center rounded-[var(--radius-ticket)] px-2 py-2 text-center sm:w-[6.75rem]',
          free ? 'bg-enamel text-chalk' : 'bg-amber text-ink',
        )}
      >
        {free ? (
          <span className="t-h2 text-balance">{t('status.free')}</span>
        ) : (
          <>
            <CountUp value={row.wait} format={(value) => n(value)} className="t-wait" />
            <span className="t-print pt-1.5">{t('status.minUnit')}</span>
          </>
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="t-h2 text-ink">{t(row.label)}</span>
        <span className="t-meta text-slate">
          {free
            ? t('status.chairsOpen', { n: n(row.chairsFree), m: n(row.chairsTotal) })
            : t('status.waiting', { n: n(row.waiting) })}
        </span>
        <span className="t-meta pt-0.5 font-semibold text-enamel-ink">
          {free ? t('home.bookNow') : t('home.joinQueue')}
        </span>
      </span>
    </SerialTicket>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   The numeral flip — still the emotional peak (design-system v2 §5)
   ──────────────────────────────────────────────────────────────────────── */

/**
 * `.flip` stacks both numerals in one grid cell and rotates one out as the
 * other rotates in. The `key`s matter: they are what makes React remount the
 * spans so the CSS animation restarts on every change.
 *
 * When `animate` is false — reduced motion, or the first frame, where there is
 * nothing to flip from — only the current value renders. Rendering both without
 * the animation would leave two numerals stacked on top of each other, because
 * globals.css strips the animation but not the layout.
 */
function FlipSerial({
  from,
  to,
  animate,
}: {
  from: string | null
  to: string
  animate: boolean
}) {
  if (!animate || from === null || from === to) {
    return (
      <span className="t-serial text-chalk" data-live>
        {to}
      </span>
    )
  }

  return (
    <span className="flip t-serial text-chalk" data-live>
      <span key={`out-${from}`} className="flip-out">
        {from}
      </span>
      <span key={`in-${to}`} className="flip-in">
        {to}
      </span>
    </span>
  )
}

export default LiveBoardDemo
