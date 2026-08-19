'use client'

import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  type Variants,
} from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The app's entire motion vocabulary, in one file.
 *
 * Two rules hold everything together:
 *
 * 1. **Transform and opacity only.** Both composite on the GPU, so a staggered
 *    list of 20 salon rows costs no layout and no paint. Animating `height`,
 *    `top` or `box-shadow` on a mid-range Android — the device this product is
 *    actually used on — drops frames immediately.
 *
 * 2. **`useReducedMotion` is checked in every primitive, not at the call site.**
 *    A consumer cannot forget it. When it is on, components still mount and
 *    still render their children; they simply arrive without travel.
 *
 * Durations and easings mirror the CSS custom properties in `globals.css` so
 * the CSS-driven and JS-driven halves of the interface feel like one system.
 */

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const
const EASE_SPRING = [0.34, 1.56, 0.64, 1] as const

/** Matches `--duration-*` in globals.css, in seconds. */
export const DURATION = {
  fast: 0.14,
  base: 0.24,
  slow: 0.42,
  slower: 0.68,
} as const

/* ────────────────────────────────────────────────────────────────────────
   Reveal — the scroll-triggered entrance
   ──────────────────────────────────────────────────────────────────────── */

type Direction = 'up' | 'down' | 'left' | 'right' | 'none'

const OFFSET: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: 18 },
  down: { x: 0, y: -18 },
  left: { x: 18, y: 0 },
  right: { x: -18, y: 0 },
  none: { x: 0, y: 0 },
}

export function Reveal({
  children,
  className,
  direction = 'up',
  delay = 0,
  duration = DURATION.slow,
  once = true,
  amount = 0.25,
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  direction?: Direction
  delay?: number
  duration?: number
  /** `false` replays the entrance every time the element re-enters view. */
  once?: boolean
  /** Fraction of the element that must be visible before it fires. */
  amount?: number
  as?: 'div' | 'section' | 'li' | 'article' | 'header' | 'footer'
}) {
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref, { once, amount })
  const reduced = useReducedMotion()

  const Component = motion[Tag]
  const offset = reduced ? OFFSET.none : OFFSET[direction]

  return (
    <Component
      ref={ref as never}
      className={className}
      initial={{ opacity: 0, ...offset }}
      animate={inView ? { opacity: 1, x: 0, y: 0 } : undefined}
      transition={{ duration: reduced ? 0 : duration, ease: EASE_OUT_QUINT, delay }}
    >
      {children}
    </Component>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   Stagger — a parent that deals its children in one at a time
   ──────────────────────────────────────────────────────────────────────── */

export function Stagger({
  children,
  className,
  step = 0.06,
  initialDelay = 0,
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  /** Gap between consecutive children, in seconds. */
  step?: number
  initialDelay?: number
  as?: 'div' | 'ul' | 'ol' | 'section'
}) {
  const reduced = useReducedMotion()
  const Component = motion[Tag]

  const variants: Variants = {
    hidden: {},
    shown: {
      transition: {
        staggerChildren: reduced ? 0 : step,
        delayChildren: reduced ? 0 : initialDelay,
      },
    },
  }

  return (
    <Component className={className} initial="hidden" animate="shown" variants={variants}>
      {children}
    </Component>
  )
}

export function StaggerItem({
  children,
  className,
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  as?: 'div' | 'li' | 'article'
}) {
  const reduced = useReducedMotion()
  const Component = motion[Tag]

  const variants: Variants = {
    hidden: { opacity: 0, y: reduced ? 0 : 16 },
    shown: {
      opacity: 1,
      y: 0,
      transition: { duration: reduced ? 0 : DURATION.slow, ease: EASE_OUT_QUINT },
    },
  }

  return (
    <Component className={className} variants={variants}>
      {children}
    </Component>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   CountUp — an animated numeral
   ──────────────────────────────────────────────────────────────────────── */

/**
 * Counts from the previous value to the next one.
 *
 * Deliberately NOT wired to `motion`'s spring: wait minutes are data, and a
 * spring overshoots — showing "23 min" for two frames when the answer is 20 is
 * exactly the small lie blueprint §11.10 rules out. A linear ramp over a fixed
 * duration lands on the number and stops.
 *
 * `format` runs on every frame, so Bangla digits animate too.
 */
export function CountUp({
  value,
  duration = DURATION.slower,
  format = (n: number) => String(n),
  className,
}: {
  value: number
  duration?: number
  format?: (n: number) => string
  className?: string
}) {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const fromRef = useRef(value)
  const frameRef = useRef<number>(0)

  useEffect(() => {
    const from = fromRef.current
    const to = value
    if (from === to) return

    // Reduced motion takes no frames and sets no state — render reads `value`
    // directly below. Calling setState here instead would be a cascading render
    // for a number that was never going to move.
    if (reduced) {
      fromRef.current = to
      return
    }

    const start = performance.now()
    const ms = duration * 1000

    const tick = (at: number) => {
      const t = Math.min(1, (at - start) / ms)
      // Ease-out so it decelerates into the final value rather than snapping.
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(Math.round(from + (to - from) * eased))
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick)
      } else {
        fromRef.current = to
      }
    }

    frameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameRef.current)
  }, [value, duration, reduced])

  return (
    <span className={className} data-live>
      {format(reduced ? value : display)}
    </span>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   Interactive wrappers
   ──────────────────────────────────────────────────────────────────────── */

/** A card that responds to hover and press. Hover is skipped on touch devices. */
export function LiftCard({
  children,
  className,
  onClick,
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  onClick?: () => void
  as?: 'div' | 'article' | 'li'
}) {
  const reduced = useReducedMotion()
  const Component = motion[Tag]

  return (
    <Component
      className={className}
      onClick={onClick}
      whileHover={reduced ? undefined : { y: -3 }}
      whileTap={reduced ? undefined : { scale: 0.99 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT_QUINT }}
    >
      {children}
    </Component>
  )
}

/** Press feedback for buttons that are not the shadcn `Button`. */
type PressableProps = Omit<
  React.ComponentPropsWithoutRef<'button'>,
  'onAnimationStart' | 'onDragStart' | 'onDragEnd' | 'onDrag' | 'ref'
>

export function Pressable({ children, className, ...rest }: PressableProps) {
  const reduced = useReducedMotion()

  return (
    <motion.button
      className={className}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      transition={{ duration: DURATION.fast, ease: EASE_SPRING }}
      {...rest}
    >
      {children}
    </motion.button>
  )
}

/* ────────────────────────────────────────────────────────────────────────
   Page and panel transitions
   ──────────────────────────────────────────────────────────────────────── */

/** Wraps route content so a navigation fades in instead of snapping. */
export function PageTransition({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduced ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE_OUT_QUINT }}
    >
      {children}
    </motion.div>
  )
}

/**
 * Height-animating disclosure, for the "Closed now" group and filter panels.
 *
 * This is the one place the transform/opacity rule is broken, because there is
 * no way to collapse a container of unknown height without animating height.
 * It is scoped to a single element and only runs on an explicit tap, so it
 * never competes with scrolling.
 */
export function Collapse({
  open,
  children,
  className,
}: {
  open: boolean
  children: ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="content"
          className={cn('overflow-hidden', className)}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE_OUT_QUINT }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export { AnimatePresence, motion, useReducedMotion }
