'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * The only animation in the app (design-system §4).
 *
 * When the serial changes the numeral flips like a mechanical counter: the
 * outgoing digit rotates out on rotateX(-90deg), the incoming rotates in,
 * 260 ms, cubic-bezier(.2,.8,.2,1). The keyframes live in globals.css
 * (`.flip` / `.flip-out` / `.flip-in`) and are killed by prefers-reduced-motion.
 *
 * Motion here means "the queue moved". If everything moves, nothing means
 * anything — so nothing else in the app animates.
 *
 * A single sr-only aria-live region announces "Now serving 15" and nothing
 * else, so a screen reader is informed rather than chatty (§8).
 */

export type NowServingProps = {
  /** null when nobody is in the chair yet. */
  serial: number | null
  /** Defaults to the dictionary's `ticket.nowServing`. */
  label?: string
  tone?: 'light' | 'dark'
  size?: 'md' | 'lg'
}

const FLIP_MS = 260
const EMPTY = '—'
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'

/**
 * globals.css already kills the keyframes under prefers-reduced-motion, but the
 * outgoing numeral shares a grid cell with the incoming one — without an
 * animation to fade it out it would sit there fully opaque and overlap. So the
 * component has to know too, and simply skips the outgoing half.
 */
function subscribeMotion(onChange: () => void): () => void {
  const mq = window.matchMedia(REDUCE_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
const getMotion = () => window.matchMedia(REDUCE_QUERY).matches
const getServerMotion = () => false

export function NowServing({ serial, label, tone = 'light', size = 'md' }: NowServingProps) {
  const { t, n } = useLocale()
  const printed = label ?? t('ticket.nowServing')

  const previous = useRef<number | null>(serial)
  /** The value flipping out. `undefined` means "not animating". */
  const [from, setFrom] = useState<number | null | undefined>(undefined)
  /** Bumped once per change so the incoming span remounts and replays. */
  const [seq, setSeq] = useState(0)

  const reduced = useSyncExternalStore(subscribeMotion, getMotion, getServerMotion)

  useEffect(() => {
    if (previous.current === serial) return
    const outgoing = previous.current
    previous.current = serial
    setFrom(outgoing)
    setSeq((s) => s + 1)
  }, [serial])

  // Tear the outgoing numeral down once it has finished. Without this it would
  // sit in the same grid cell forever — harmless while animated to opacity 0,
  // but fully opaque and overlapping under prefers-reduced-motion.
  useEffect(() => {
    if (from === undefined) return
    const id = setTimeout(() => setFrom(undefined), FLIP_MS + 60)
    return () => clearTimeout(id)
  }, [from, seq])

  const format = (value: number | null) => (value === null ? EMPTY : n(value))

  const numberClass = size === 'lg' ? 't-wait' : 't-serial'
  const numberTone = tone === 'dark' ? 'text-chalk' : 'text-ink'
  const labelTone = tone === 'dark' ? 'text-mirror' : 'text-slate'
  const animating = from !== undefined && !reduced

  return (
    <span
      className={cn(
        size === 'lg' ? 'flex flex-col gap-1.5' : 'flex flex-wrap items-baseline gap-x-2 gap-y-1',
      )}
    >
      <span className={cn('t-print', labelTone)} aria-hidden="true">
        {printed}
      </span>

      <span className={cn('flip', numberClass, numberTone)} aria-hidden="true">
        {animating && (
          <span key={`out-${seq}`} className="flip-out">
            {format(from)}
          </span>
        )}
        <span key={`in-${seq}`} className={animating ? 'flip-in' : undefined}>
          {format(serial)}
        </span>
      </span>

      <span className="sr-only" aria-live="polite">
        {serial === null ? printed : `${printed} ${n(serial)}`}
      </span>
    </span>
  )
}

export default NowServing
