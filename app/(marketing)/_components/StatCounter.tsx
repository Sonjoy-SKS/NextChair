'use client'

import { useEffect, useRef, useState } from 'react'
import { CountUp } from '@/components/motion'
import { useLocale } from '@/lib/i18n/client'

/**
 * A single honest number, counted up when it scrolls into view.
 *
 * Every value this renders is a fact about the product — the poll interval, the
 * commission, the number of buttons an owner touches in a day — never a market
 * size. A landing page counting up to an invented "1,200 salons" is the same
 * class of lie as an invented wait time.
 *
 * Two things make it work honestly:
 *
 * 1. `CountUp` only animates when the value it is holding *changes*, so the
 *    ramp has to start from zero. Zero is not the answer, so a second copy of
 *    the real number is rendered behind a `noscript` swap (see `.stat-static`
 *    and the rule in `page.tsx`). With scripting off the reader gets the true
 *    figure rather than a permanent "0% between live updates".
 * 2. Reduced motion is handled inside `CountUp` itself, which snaps instead of
 *    ramping. Nothing here reads the media query — that is the primitive's job,
 *    and reading it during render would risk a hydration mismatch.
 *
 * `IntersectionObserver` is plain DOM, not a second animation library.
 */
export function StatCounter({
  value,
  suffix,
  label,
}: {
  value: number
  /** Already translated. '%' or 's', or nothing. */
  suffix?: string
  /** Already translated. */
  label: string
}) {
  const { n } = useLocale()
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const node = ref.current
    if (!node) return

    // No observer (very old browser): show the real number on the next frame
    // rather than leaving a zero on screen.
    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(frame)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(value)
          observer.disconnect()
        }
      },
      { threshold: 0.4 },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [value])

  return (
    <div ref={ref} className="flex flex-col gap-1">
      <span className="stat-live t-serial t-gradient">
        <CountUp value={shown} format={(v) => n(v)} />
        {suffix}
      </span>
      {/* Swapped in by the noscript rule on the page. Hidden — and therefore
          not announced — whenever scripting is on. */}
      <span className="stat-static t-serial t-gradient hidden">
        {n(value)}
        {suffix}
      </span>
      <span className="t-meta text-slate">{label}</span>
    </div>
  )
}

export default StatCounter
