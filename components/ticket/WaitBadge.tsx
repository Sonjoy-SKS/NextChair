'use client'

import { useSyncExternalStore } from 'react'
import { CountUp } from '@/components/motion'
import type { LiveStatus } from '@/lib/availability/types'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Fill + text + SHAPE from a LiveStatus (design-system §2, kept verbatim in v2).
 *
 * Status is never colour alone: colour-blind users, direct sunlight and a
 * cracked screen all break a colour-only signal, so every badge carries a
 * label AND a shape cue. The cues are drawn as inline SVG rather than text
 * glyphs (●◐○╱) because glyph rendering varies too much across Android fonts.
 *
 * Precedence: closed → stale → free → short wait → long wait.
 *
 * The big variant ramps the minutes with `<CountUp>` so a 20 s poll reads as the
 * queue moving rather than as the screen glitching. It is deliberately not a
 * spring: wait minutes are data, and overshoot would show a figure that is not
 * true for two frames (v2 §5).
 */

export type WaitBadgeProps = {
  status: LiveStatus
  size?: 'sm' | 'lg'
  className?: string
}

type Cue = 'closed' | 'stale' | 'free' | 'short' | 'long'

/** ≤ 20 min is amber, above is signal (§2). */
const SHORT_WAIT_MAX = 20

function resolveCue(status: LiveStatus): Cue {
  if (!status.isOpen) return 'closed'
  if (status.confidence === 'stale') return 'stale'
  if (status.freeChairs > 0) return 'free'
  return status.waitMin <= SHORT_WAIT_MAX ? 'short' : 'long'
}

const FILL: Record<Cue, string> = {
  closed: 'bg-mirror text-slate border border-line',
  stale: 'bg-mirror text-slate border border-dashed border-line',
  free: 'bg-enamel text-chalk',
  short: 'bg-amber text-ink',
  long: 'bg-signal text-chalk',
}

/* ── the shape cues ──────────────────────────────────────────────────────── */

function ShapeCue({ cue, px }: { cue: Cue; px: number }) {
  const stroke = 1.5
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 10 10"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      {cue === 'free' && <circle cx="5" cy="5" r="4" fill="currentColor" />}

      {cue === 'short' && (
        <>
          <circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth={stroke} />
          <path d="M5 1.1 A3.9 3.9 0 0 1 5 8.9 Z" fill="currentColor" />
        </>
      )}

      {cue === 'long' && (
        <circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth={stroke} />
      )}

      {cue === 'stale' && (
        <circle
          cx="5"
          cy="5"
          r="3.9"
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeDasharray="2.4 2.1"
          strokeLinecap="round"
        />
      )}

      {cue === 'closed' && (
        <>
          <circle cx="5" cy="5" r="3.9" fill="none" stroke="currentColor" strokeWidth={stroke} />
          <line
            x1="2.4"
            y1="7.6"
            x2="7.6"
            y2="2.4"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}

/* ── "last seen 2h ago" ──────────────────────────────────────────────────── */

const MINUTE_MS = 60_000

/**
 * One minute-resolution clock shared by every badge on the page — a wait board
 * with twenty rows should tick once, not twenty times. Read through
 * useSyncExternalStore so the server snapshot is `null`: relative time is
 * clock-dependent and would otherwise hydrate into a mismatch.
 */
const clockListeners = new Set<() => void>()
let clockTimer: ReturnType<typeof setInterval> | null = null
let clockSnapshot = 0

function readClock(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS
}

function subscribeClock(onChange: () => void): () => void {
  clockListeners.add(onChange)
  if (clockTimer === null) {
    clockSnapshot = readClock()
    clockTimer = setInterval(() => {
      clockSnapshot = readClock()
      for (const listener of clockListeners) listener()
    }, MINUTE_MS)
  }
  return () => {
    clockListeners.delete(onChange)
    if (clockListeners.size === 0 && clockTimer !== null) {
      clearInterval(clockTimer)
      clockTimer = null
    }
  }
}

/** Stable within the minute, which is what useSyncExternalStore requires. */
const getClock = () => clockSnapshot
const getServerClock = (): number | null => null

export function WaitBadge({ status, size = 'sm', className }: WaitBadgeProps) {
  const { t, n } = useLocale()
  const cue = resolveCue(status)
  const now = useSyncExternalStore(subscribeClock, getClock, getServerClock)

  function staleLabel(): string {
    if (!now || status.lastActivityAt === null) return t('status.staleShort')
    const seen = Date.parse(status.lastActivityAt)
    if (Number.isNaN(seen)) return t('status.staleShort')
    const mins = Math.max(1, Math.round((now - seen) / MINUTE_MS))
    const ago =
      mins < 60
        ? t('time.minShort', { n: n(mins) })
        : t('time.hourShort', { n: n(Math.floor(mins / 60)) })
    return t('status.stale', { n: ago })
  }

  const label =
    cue === 'closed'
      ? t('status.closed')
      : cue === 'stale'
        ? staleLabel()
        : cue === 'free'
          ? t('status.free')
          : t('status.wait', { n: n(status.waitMin) })

  /* ── compact inline pill ──────────────────────────────────────────────── */
  if (size === 'sm') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 t-meta whitespace-nowrap',
          FILL[cue],
          className,
        )}
      >
        <ShapeCue cue={cue} px={9} />
        <span className={cue === 'short' || cue === 'long' ? 't-num' : undefined}>{label}</span>
      </span>
    )
  }

  /* ── the big block on a wait-board row: the number is the loudest thing ── */
  const isTimed = cue === 'short' || cue === 'long'

  return (
    <span
      className={cn(
        // `.sheen` paints the lit-from-above hairline; the fill stays a flat
        // token because the three status hues have to stay tellable apart at a
        // glance, and a gradient blurs where one ends and the next begins.
        'sheen rounded-card flex min-w-[6.75rem] flex-col items-center justify-center gap-1 px-3 py-2.5 text-center shadow-[var(--shadow-sm)]',
        // A FIXED footprint, not a content-sized one. `.t-wait` is ~44px on a
        // phone and 72px on a monitor while "Free now" is one 18px line, so a
        // 20 s poll that flips a salon from free to a wait would otherwise grow
        // the badge — and shove every row below it down the page. The floor is
        // the tallest cue at each breakpoint, so nothing ever moves.
        'min-h-[5.75rem] md:min-h-[7.25rem]',
        FILL[cue],
        className,
      )}
    >
      <span className="sr-only">{label}</span>

      {isTimed ? (
        <>
          <span aria-hidden="true">
            <CountUp
              className="t-wait"
              value={status.waitMin}
              format={(value) => `~${n(value)}`}
            />
          </span>
          <span className="t-print flex items-center gap-1.5" aria-hidden="true">
            <ShapeCue cue={cue} px={9} />
            {t('status.minUnit')}
          </span>
        </>
      ) : (
        <>
          <ShapeCue cue={cue} px={10} />
          <span
            className={cn(
              'leading-tight',
              cue === 'stale' ? 't-meta' : 't-h2 uppercase tracking-[0.06em]',
            )}
            aria-hidden="true"
          >
            {label}
          </span>
        </>
      )}
    </span>
  )
}

export default WaitBadge
