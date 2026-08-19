'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { MapSkeleton } from '@/components/map/MapSkeleton'
import { Stepper } from '@/components/owner/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSalon } from '@/lib/actions/salon'
import { SEED_CENTER } from '@/lib/constants'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { LatLng } from '@/lib/utils/geo'
import { cn } from '@/lib/utils'

/**
 * Two steps: who you are, then where you are. Nothing else — a new owner should
 * reach a published salon in under three minutes on a 360px screen, and every
 * field added here is a field standing between them and that.
 *
 * Leaflet is loaded only when step 2 renders, and only in the browser.
 */
const PinDropMap = dynamic(
  () => import('@/components/map/PinDropMap').then((m) => m.PinDropMap),
  { ssr: false, loading: () => <MapSkeleton className="h-[24.5rem]" /> },
)

type Draft = {
  name: string
  phone: string
  area: string
  city: string
  addressLine: string
  about: string
}

const EMPTY: Draft = { name: '', phone: '', area: '', city: '', addressLine: '', about: '' }

/** Which step owns which field, so a server error sends the owner to the right one. */
const STEP_ONE_FIELDS = ['name', 'phone', 'area', 'city', 'addressLine', 'about']

export function OnboardingForm() {
  const t = useT()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [pin, setPin] = useState<LatLng>({ lat: SEED_CENTER.lat, lng: SEED_CENTER.lng })
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  function set<K extends keyof Draft>(key: K, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (!(key in previous)) return previous
      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  function goToPin() {
    // A cheap local check so nobody walks to step 2 and back. The server check
    // is the real one.
    const missing: Record<string, MessageKey> = {}
    if (draft.name.trim().length < 2) missing.name = 'auth.required'
    if (draft.phone.trim().length === 0) missing.phone = 'auth.required'
    if (draft.area.trim().length < 2) missing.area = 'auth.required'
    if (draft.city.trim().length < 2) missing.city = 'auth.required'
    if (Object.keys(missing).length > 0) {
      setErrors(missing)
      return
    }
    setStep(1)
  }

  function submit() {
    startTransition(async () => {
      try {
        const result = await createSalon({
          name: draft.name,
          phone: draft.phone,
          area: draft.area,
          city: draft.city,
          addressLine: draft.addressLine || null,
          about: draft.about || null,
          // ⚠ lat is latitude, lng is longitude — see the comment on
          // setSalonLocation in lib/actions/salon.ts.
          lat: pin.lat,
          lng: pin.lng,
        })

        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          if (Object.keys(result.fields ?? {}).some((f) => STEP_ONE_FIELDS.includes(f))) {
            setStep(0)
          }
          return
        }

        toast.success(t('onb.created'))
        // Navigation lives here, not in the action: `redirect()` throws, and the
        // action's own catch would turn that into a server error.
        router.replace('/dashboard/services')
        router.refresh()
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <Stepper steps={[t('onb.step1'), t('onb.step2')]} current={step} />

      {step === 0 ? (
        <div className="bento flex flex-col gap-4 p-4 sm:p-6">
          {/* Two columns from `sm`. Six single-file fields is a long scroll on a
              phone and a very odd-looking column on anything wider. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <OwnerField
              label={t('onb.name')}
              className="sm:col-span-2"
              placeholder={t('onb.namePlaceholder')}
              value={draft.name}
              onChange={(v) => set('name', v)}
              error={errors.name ? t(errors.name) : undefined}
              autoComplete="organization"
            />
            <OwnerField
              label={t('onb.phone')}
              value={draft.phone}
              onChange={(v) => set('phone', v)}
              error={errors.phone ? t(errors.phone) : undefined}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
            />
            <OwnerField
              label={t('onb.area')}
              hint={t('onb.areaHint')}
              value={draft.area}
              onChange={(v) => set('area', v)}
              error={errors.area ? t(errors.area) : undefined}
            />
            <OwnerField
              label={t('onb.city')}
              value={draft.city}
              onChange={(v) => set('city', v)}
              error={errors.city ? t(errors.city) : undefined}
              autoComplete="address-level2"
            />
            <OwnerField
              label={t('onb.address')}
              value={draft.addressLine}
              onChange={(v) => set('addressLine', v)}
              error={errors.addressLine ? t(errors.addressLine) : undefined}
              autoComplete="street-address"
            />
            <OwnerField
              label={t('onb.about')}
              className="sm:col-span-2"
              value={draft.about}
              onChange={(v) => set('about', v)}
              error={errors.about ? t(errors.about) : undefined}
              multiline
            />
          </div>

          <Button type="button" size="lg" onClick={goToPin} className="sm:self-end">
            {t('action.next')}
          </Button>
        </div>
      ) : (
        <div className="bento flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="t-h2">{t('onb.pinTitle')}</h2>
            <p className="t-meta text-slate max-w-[46ch]">{t('onb.pinHint')}</p>
          </div>

          <PinDropMap value={pin} onChange={setPin} />

          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button
              type="button"
              size="lg"
              className="sm:flex-1"
              onClick={submit}
              disabled={pending}
            >
              {t('onb.finish')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => setStep(0)}
              disabled={pending}
            >
              {t('action.back')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── one labelled field ─────────────────────────────────────────────────── */

/** Shared with SettingsForm — the two screens edit the same salon columns. */
export function OwnerField({
  label,
  hint,
  error,
  value,
  onChange,
  multiline,
  className,
  ...rest
}: {
  label: string
  hint?: string
  error?: string
  value: string
  onChange: (next: string) => void
  multiline?: boolean
  /** Grid placement from the caller — `sm:col-span-2` for the full-width rows. */
  className?: string
  type?: string
  inputMode?: 'tel' | 'text' | 'numeric'
  placeholder?: string
  autoComplete?: string
}) {
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>

      {multiline ? (
        <textarea
          id={id}
          value={value}
          rows={3}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => onChange(event.target.value)}
          className="border-line bg-chalk text-ink placeholder:text-slate aria-invalid:border-signal focus-visible:outline-ink w-full rounded-[var(--radius-card)] border px-3 py-2 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 md:text-[0.9375rem]"
          {...rest}
        />
      ) : (
        // ⚠ `h-14`. The shared `Input` is 44px — the CUSTOMER tap-target floor.
        // Owner screens are 56px (quality floor), and every field on this form
        // and on Settings was two sizes under it.
        <Input
          id={id}
          className="h-14"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => onChange(event.target.value)}
          {...rest}
        />
      )}

      {hint ? (
        <p id={`${id}-hint`} className="t-meta text-slate">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="t-meta text-signal">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export default OnboardingForm
