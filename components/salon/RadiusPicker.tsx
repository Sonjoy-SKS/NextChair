'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Pressable } from '@/components/motion'
import { MAX_RADIUS_M, MIN_RADIUS_M } from '@/lib/availability/constants'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * How far the board looks. Lives inside the location line —
 * `Near Bashundhara · 3 km` — where the `3 km` is the control.
 *
 * It is a popover rather than a permanent rail because radius is a setting the
 * customer touches twice a month, and the board only has room for one loud
 * thing per row (the wait number).
 */

export const RADIUS_STEPS_M = [1000, 3000, 5000, 10_000, 15_000] as const

/** "Search a wider area" — one step out, capped at the engine's maximum. */
export function widerRadius(radiusM: number): number {
  const next = RADIUS_STEPS_M.find((step) => step > radiusM)
  return Math.min(next ?? MAX_RADIUS_M, MAX_RADIUS_M)
}

export function canWiden(radiusM: number): boolean {
  return radiusM < MAX_RADIUS_M
}

/** Latin digits — the caller localises them through `n()`. `3000` → `3`. */
export function radiusKm(radiusM: number): string {
  const km = radiusM / 1000
  return Number.isInteger(km) ? String(km) : km.toFixed(1)
}

export type RadiusPickerProps = {
  radiusM: number
  onChange: (radiusM: number) => void
  className?: string
}

export function RadiusPicker({ radiusM, onChange, className }: RadiusPickerProps) {
  const { t, n } = useLocale()
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const label = t('home.radius', { n: n(radiusKm(radiusM)) })

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t('home.radiusLabel')}
        onClick={() => setOpen((value) => !value)}
        className="border-line bg-chalk text-ink hover:bg-mirror rounded-pill inline-flex h-11 items-center gap-1 border px-3 whitespace-nowrap shadow-[var(--shadow-xs)] transition-colors duration-150"
      >
        <span className="t-meta t-num" data-live>
          {label}
        </span>
        <ChevronDown
          className={cn(
            'text-slate size-3.5 shrink-0 transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          id={panelId}
          /* The panel used to be `left-0` with a viewport-wide max: at 360px
             the trigger sits about 150px in, so a 328px panel ran 118px off
             the right edge and gave the whole board a horizontal scrollbar.
             It is now centred on its trigger and sized in one step, so it
             fits inside 360px wherever the trigger lands. From `lg` it goes
             back to left-aligned, where there is room. */
          className="bento absolute top-full left-1/2 z-20 mt-2 flex w-[min(19rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col gap-2 p-3 shadow-[var(--shadow-lg)] lg:left-0 lg:translate-x-0"
        >
          <p className="t-print text-slate">{t('home.radiusLabel')}</p>

          {/* A grid, not a scroller: five steps in a hidden overflow are five
              steps nobody finds. */}
          <div className="grid grid-cols-3 gap-2">
            {RADIUS_STEPS_M.filter(
              (step) => step >= MIN_RADIUS_M && step <= MAX_RADIUS_M,
            ).map((step) => (
              <Pressable
                key={step}
                type="button"
                aria-pressed={step === radiusM}
                onClick={() => {
                  onChange(step)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className={cn(
                  'rounded-pill t-meta t-num inline-flex h-11 min-w-0 items-center justify-center border px-3 whitespace-nowrap transition-colors duration-150',
                  step === radiusM
                    ? 'border-transparent text-chalk shadow-[var(--shadow-lift)]'
                    : 'border-line bg-chalk text-ink hover:bg-mirror',
                )}
                style={step === radiusM ? { background: 'var(--gradient-ink)' } : undefined}
              >
                {t('home.radius', { n: n(radiusKm(step)) })}
              </Pressable>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default RadiusPicker
