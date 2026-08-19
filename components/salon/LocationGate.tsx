'use client'

import { useId, useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DHAKA_AREAS, type GeoErrorKind, type GeoPhase } from '@/lib/hooks/useGeolocation'
import { useT } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Explain, then ask, then never nag (design-system §5.1).
 *
 * The browser's permission dialog gives no reason, so the reason goes here,
 * BEFORE the prompt: "we use your location to sort salons by how soon you would
 * be done". A customer who taps Block once is very hard to win back.
 *
 * Every failure — denied, unavailable, timed out — falls through to the area
 * picker with the areas open, so there is no branch where the screen just stops.
 * The choice is remembered by `useGeolocation`, which is why this component only
 * appears on the first visit or when the customer taps [change] themselves.
 */

export type LocationGateProps = {
  phase: GeoPhase
  error: GeoErrorKind | null
  /** A location is already chosen, so the gate can be closed again. */
  canDismiss: boolean
  onUseDevice: () => void
  onPickArea: (areaId: string) => void
  onDismiss: () => void
  className?: string
}

export function LocationGate({
  phase,
  error,
  canDismiss,
  onUseDevice,
  onPickArea,
  onDismiss,
  className,
}: LocationGateProps) {
  const t = useT()
  const [areasOpen, setAreasOpen] = useState(false)
  const titleId = useId()

  const isLocating = phase === 'locating'
  // A failure is never a dead end: the way out is already on screen.
  const showAreas = areasOpen || error !== null

  const errorMessage =
    error === 'denied'
      ? t('loc.denied')
      : error === null
        ? null
        : t('loc.unavailable')

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'border-line bg-chalk rounded-card flex flex-col gap-3 border p-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="bg-mirror text-enamel-ink flex size-11 shrink-0 items-center justify-center rounded-pill"
        >
          <MapPin className="size-5" />
        </span>

        <div className="min-w-0">
          <h2 id={titleId} className="t-h2 text-ink">
            {t('loc.title')}
          </h2>
          {errorMessage ? <p className="t-body text-ink">{errorMessage}</p> : null}
          <p className="t-body text-slate">{t('loc.why')}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Button type="button" onClick={onUseDevice} disabled={isLocating}>
          {isLocating ? t('loc.locating') : t('loc.allow')}
        </Button>

        <Button
          type="button"
          variant="secondary"
          aria-expanded={showAreas}
          onClick={() => setAreasOpen(true)}
        >
          {t('loc.pickArea')}
        </Button>
      </div>

      {showAreas ? (
        <div className="flex flex-col gap-2">
          <p className="t-print text-slate">{t('loc.areaTitle')}</p>
          <ul className="grid grid-cols-2 gap-2">
            {DHAKA_AREAS.map((area) => (
              <li key={area.id}>
                <button
                  type="button"
                  onClick={() => onPickArea(area.id)}
                  className="border-line bg-chalk text-ink hover:bg-ink/5 t-meta flex h-11 w-full items-center rounded-card border px-3 text-left transition-colors duration-150"
                >
                  <span className="truncate">{area.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {canDismiss ? (
        <Button type="button" variant="ghost" onClick={onDismiss}>
          {t('action.close')}
        </Button>
      ) : null}
    </section>
  )
}

export default LocationGate
