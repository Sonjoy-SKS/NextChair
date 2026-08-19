'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/common/EmptyState'
import { useLocale } from '@/lib/i18n/client'
import { formatMoney } from '@/lib/utils/money'
import { cn } from '@/lib/utils'

/**
 * Multi-select with a running total in a sticky bar (design-system §5.2).
 *
 * Tapping anywhere on the row selects it — a 20px checkbox is a fine affordance
 * and a terrible target, so the whole 56px row is the control.
 *
 * A picked row is never signalled by colour alone: it carries an enamel rail at
 * the left edge, a filled brand-gradient check, and a tinted ground. That trio
 * survives sunlight and a colour-blind reader, which a green wash does not.
 *
 * Two modes, one component: uncontrolled with a `continueHref` (the salon page,
 * which is a Server Component and cannot hand over a callback), or controlled by
 * `BookingFlow` in step 1.
 */

export type ServiceOption = {
  id: string
  name: string
  nameBn: string | null
  description: string | null
  durationMin: number
  priceMinor: number
}

export type ServicePickerProps = {
  services: ServiceOption[]
  /** Controlled selection. Omit to let the component own it. */
  selectedIds?: string[]
  onChange?: (ids: string[]) => void
  /** Where Continue goes; `?services=…` is appended. Ignored if `onContinue` is set. */
  continueHref?: string
  onContinue?: () => void
  /** Already translated. Defaults to the dictionary's `action.continue`. */
  continueLabel?: string
  /** Applied to the floating total bar — `lg:hidden` where a panel replaces it. */
  totalBarClassName?: string
  className?: string
}

/**
 * How far the floating bar has to sit above the bottom of the viewport.
 *
 * `--cust-dock` is published by the customer shell: on a phone it is the tab
 * bar plus the home indicator, and from `lg` — where there is no tab bar — it
 * collapses to a plain gutter. The bar used to hard-code the phone value, so on
 * a desktop it floated 56px above nothing.
 */
const STICKY_BOTTOM = 'var(--cust-dock, calc(3.5rem + env(safe-area-inset-bottom) + 0.5rem))'

/**
 * CSS entrance, not `<Stagger>`: the menu is rendered on the SERVER, and a JS
 * stagger would ship `opacity: 0` in the HTML — a hydration that never arrives
 * would leave the customer looking at an empty price list (v2 §5).
 */
const STAGGER_STEP_MS = 60
const STAGGER_CAP = 8

function riseDelay(index: number): CSSProperties {
  return { '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms` } as CSSProperties
}

export function ServicePicker({
  services,
  selectedIds,
  onChange,
  continueHref,
  onContinue,
  continueLabel,
  totalBarClassName,
  className,
}: ServicePickerProps) {
  const { t, n, locale } = useLocale()
  const router = useRouter()
  const [internal, setInternal] = useState<string[]>(selectedIds ?? [])

  const selected = selectedIds ?? internal

  function toggle(id: string) {
    const next = selected.includes(id)
      ? selected.filter((value) => value !== id)
      : [...selected, id]
    if (onChange) onChange(next)
    else setInternal(next)
  }

  const total = useMemo(() => {
    const chosen = services.filter((service) => selected.includes(service.id))
    return {
      count: chosen.length,
      minutes: chosen.reduce((sum, service) => sum + service.durationMin, 0),
      priceMinor: chosen.reduce((sum, service) => sum + service.priceMinor, 0),
    }
  }, [services, selected])

  if (services.length === 0) {
    return <EmptyState title={t('salon.noServices')} className={className} />
  }

  function handleContinue() {
    if (onContinue) {
      onContinue()
      return
    }
    if (continueHref) {
      router.push(`${continueHref}?services=${selected.join(',')}`)
    }
  }

  return (
    <section className={cn('flex flex-col gap-3', className)} aria-label={t('salon.services')}>
      <div className="flex flex-col gap-0.5">
        <h2 className="t-print text-slate">{t('salon.services')}</h2>
        <p className="t-meta text-slate">{t('salon.servicesLead')}</p>
      </div>

      <ul className="bento divide-line-soft divide-y">
        {services.map((service, index) => {
          const checked = selected.includes(service.id)
          const label = locale === 'bn' && service.nameBn ? service.nameBn : service.name

          const row = (
            /* The whole 56px row is the control — a 20px box is a fine
               affordance and a terrible tap target (§8). */
            <button
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggle(service.id)}
              className={cn(
                'relative flex min-h-14 w-full items-center gap-3 py-3 pr-4 pl-5 text-left transition-colors duration-150',
                checked ? 'bg-enamel-soft' : 'hover:bg-mirror',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'bg-enamel absolute inset-y-2 left-2 w-1 rounded-pill transition-opacity duration-150',
                  checked ? 'opacity-100' : 'opacity-0',
                )}
              />

              <span
                aria-hidden
                className={cn(
                  'rounded-field flex size-6 shrink-0 items-center justify-center border transition-colors duration-150',
                  checked ? 'text-chalk border-transparent' : 'border-line bg-chalk',
                )}
                style={checked ? { background: 'var(--gradient-brand)' } : undefined}
              >
                {checked ? <Check className="size-4" strokeWidth={3} /> : null}
              </span>

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="t-body text-ink truncate font-medium">{label}</span>
                {service.description ? (
                  <span className="t-meta text-slate truncate">{service.description}</span>
                ) : null}
              </span>

              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="t-num t-body text-ink">
                  {formatMoney(service.priceMinor, locale)}
                </span>
                <span className="t-meta text-slate flex items-center gap-1">
                  <Clock className="size-3" aria-hidden />
                  <span className="t-num">
                    {t('salon.durationMin', { n: n(service.durationMin) })}
                  </span>
                </span>
              </span>
            </button>
          )

          return (
            <li key={service.id} className="rise" style={riseDelay(index)}>
              {row}
            </li>
          )
        })}
      </ul>

      {/* ── the running total, only once something is chosen ───────────────── */}
      {total.count > 0 ? (
        <div
          className={cn(
            'glass rounded-tile sticky z-20 flex items-center gap-3 px-4 py-2.5 shadow-[var(--shadow-lg)]',
            totalBarClassName,
          )}
          style={{ bottom: STICKY_BOTTOM }}
        >
          <p className="t-meta text-ink min-w-0 flex-1" data-live>
            {t(total.count === 1 ? 'salon.selected' : 'salon.selectedPlural', {
              n: n(total.count),
              min: n(total.minutes),
              price: formatMoney(total.priceMinor, locale),
            })}
          </p>
          <Button type="button" onClick={handleContinue}>
            {continueLabel ?? t('action.continue')}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

export default ServicePicker
