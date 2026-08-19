'use client'

import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Two small owner controls that share a name and nothing else.
 *
 *   `Stepper`       — where you are in the onboarding flow.
 *   `NumberStepper` — a −/+ control for minutes and taka.
 *
 * Both keep numerals in `.t-num` (Space Mono is reserved for numerals) and both
 * hit the 56px owner tap target. Neither owns any copy: every string arrives
 * already translated.
 */

/* ── flow position ──────────────────────────────────────────────────────── */

export type StepperProps = {
  /** Already-translated step labels, in order. */
  steps: string[]
  /** Zero-based index of the step being shown. */
  current: number
  className?: string
}

export function Stepper({ steps, current, className }: StepperProps) {
  return (
    // `flex-wrap`: two pills and a connector overflowed a 360px screen the
    // moment a step label ran past one word, and the page scrolled sideways.
    <ol className={cn('flex flex-wrap items-center gap-2', className)}>
      {steps.map((label, index) => {
        const active = index === current
        const done = index < current
        return (
          <li key={label} className="flex min-w-0 items-center gap-2">
            <span
              aria-current={active ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 rounded-pill border px-3 py-1.5',
                active
                  ? 'border-enamel bg-enamel text-chalk'
                  : done
                    ? 'border-enamel text-enamel-ink'
                    : 'border-line text-slate',
              )}
            >
              <span className="t-num text-[0.8125rem] leading-none">{index + 1}</span>
              <span className="t-meta truncate">{label}</span>
            </span>
            {index < steps.length - 1 ? (
              <span aria-hidden="true" className="bg-line h-px w-3 shrink-0" />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

/* ── numeric control ────────────────────────────────────────────────────── */

export type NumberStepperProps = {
  /** Already translated. */
  label: string
  value: number
  onChange: (next: number) => void
  min: number
  max: number
  step: number
  /** Already translated — `min`, `৳`, and so on. Rendered after the number. */
  suffix?: string
  /**
   * Accessible names for the two buttons. They default to the translated field
   * label prefixed with − and +, which needs no dictionary entry of its own.
   */
  decreaseLabel?: string
  increaseLabel?: string
  disabled?: boolean
  className?: string
  /**
   * Extra classes on the visible label. `xl:sr-only` is the one that matters:
   * on the wide services table the column heading already says "Duration", and
   * repeating it above every one of twenty steppers is what turns a table back
   * into a stack of cards. The label element is never removed — only hidden —
   * so the `<label for>` association survives.
   */
  labelClassName?: string
}

export function NumberStepper({
  label,
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  decreaseLabel,
  increaseLabel,
  disabled,
  className,
  labelClassName,
}: NumberStepperProps) {
  const id = useId()

  function clamp(next: number): number {
    if (!Number.isFinite(next)) return min
    return Math.min(max, Math.max(min, Math.round(next)))
  }

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('t-meta text-slate', labelClassName)}>
        {label}
      </label>
      <div className="border-line bg-chalk flex h-14 items-center rounded-[var(--radius-card)] border">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-14 w-12 rounded-r-none"
          aria-label={decreaseLabel ?? `− ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
        >
          <Minus aria-hidden />
        </Button>

        <span className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
          <input
            id={id}
            type="number"
            inputMode="numeric"
            className="t-num w-full min-w-0 bg-transparent text-center text-lg outline-none [appearance:textfield] focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            value={String(value)}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={(event) => onChange(clamp(Number(event.target.value)))}
          />
          {suffix ? (
            <span aria-hidden="true" className="t-meta text-slate shrink-0 pr-1">
              {suffix}
            </span>
          ) : null}
        </span>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-14 w-12 rounded-l-none"
          aria-label={increaseLabel ?? `+ ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  )
}
