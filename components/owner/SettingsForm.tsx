'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { ImageOff } from 'lucide-react'
import { useId, useState, useTransition, type ReactNode } from 'react'
import { toast } from 'sonner'
import { MapSkeleton } from '@/components/map/MapSkeleton'
import { OwnerField } from '@/components/owner/OnboardingForm'
import { NumberStepper } from '@/components/owner/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  setSalonLocation,
  updateSalonDetails,
  updateSalonSettings,
  updateSalonCover,
} from '@/lib/actions/salon'
import { SEED_CENTER } from '@/lib/constants'
import { isAllowedImageUrl } from '@/lib/image-hosts'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { LatLng } from '@/lib/utils/geo'
import { cn } from '@/lib/utils'

/* ── cover photo ────────────────────────────────────────────────────────────
   TODO(phase-1.5): this is a URL field, not an upload. Build-order phase 1.5
   wants `@vercel/blob` so an owner can photograph their shop front and drop it
   in — which is what every owner will actually try to do. The package is not
   installed and CLAUDE.md rule 25 says a new dependency needs the owner's
   sign-off, so the field is made genuinely usable instead: live preview, host
   validation, and copy that says what a working link looks like.

   The allowlist is NOT repeated here. `lib/image-hosts.ts` is the one list, and
   `next.config.ts` (`images.remotePatterns`) and `lib/validation/salon.ts` both
   read it too — so this check, the server check and what `next/image` will
   actually serve cannot drift apart. That matters because an unlisted host does
   not degrade: `next/image` throws at render time, on the PUBLIC salon page,
   where a customer is the one who finds out. */

type CoverProblem = 'badUrl' | 'badHost' | null

/** Splits "not a URL" from "URL we cannot serve" so the message can say which. */
function checkCoverUrl(raw: string): CoverProblem {
  const value = raw.trim()
  if (value.length === 0) return null

  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return 'badUrl'
  }
  if (parsed.protocol !== 'https:') return 'badUrl'

  return isAllowedImageUrl(value) ? null : 'badHost'
}

/**
 * Four independent sections, each with its own `Save changes`, because they are
 * four different jobs: who you are, where you are, what you look like, and how
 * bookings work. Nothing here saves on blur — an owner mid-edit on a slow
 * connection should never wonder what got written.
 *
 * They are separate SUBMITS, not just separate headings. The photo used to
 * share the booking-rules save, so a photo URL the allowlist rejected silently
 * blocked auto-confirm, walk-ins, slot step, buffer and lead time — a working
 * form that refused to write anything, which is indistinguishable from broken.
 */
const PinDropMap = dynamic(
  () => import('@/components/map/PinDropMap').then((m) => m.PinDropMap),
  { ssr: false, loading: () => <MapSkeleton className="h-[24.5rem]" /> },
)

export type SalonSettings = {
  id: string
  name: string
  phone: string | null
  area: string | null
  city: string | null
  addressLine: string | null
  about: string | null
  lat: number | null
  lng: number | null
  coverImageUrl: string | null
  autoConfirm: boolean
  acceptsWalkins: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}

export function SettingsForm({ salon }: { salon: SalonSettings }) {
  const t = useT()

  return (
    <div className="flex flex-col gap-6">
      <DetailsSection salon={salon} />
      <LocationSection salon={salon} />
      <CoverSection salon={salon} />
      <BookingSection salon={salon} />
      <p className="t-meta text-slate">{t('book.payAtShop')}</p>
    </div>
  )
}

/* ── salon details ──────────────────────────────────────────────────────── */

function DetailsSection({ salon }: { salon: SalonSettings }) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  const [name, setName] = useState(salon.name)
  const [phone, setPhone] = useState(salon.phone ?? '')
  const [area, setArea] = useState(salon.area ?? '')
  const [city, setCity] = useState(salon.city ?? '')
  const [addressLine, setAddressLine] = useState(salon.addressLine ?? '')
  const [about, setAbout] = useState(salon.about ?? '')

  function save() {
    startTransition(async () => {
      try {
        const result = await updateSalonDetails({
          salonId: salon.id,
          name,
          phone,
          area,
          city,
          addressLine: addressLine || null,
          about: about || null,
        })
        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }
        setErrors({})
        toast.success(t('set.saved'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <Section title={t('set.details')}>
      {/* Two columns from `sm`. These are short fields — a 900px-wide screen
          showing one 80-character-wide input per row is a phone form that has
          been stretched, not a desktop form. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <OwnerField
          label={t('onb.name')}
          className="sm:col-span-2"
          value={name}
          onChange={setName}
          error={errors.name ? t(errors.name) : undefined}
        />
        <OwnerField
          label={t('onb.phone')}
          value={phone}
          onChange={setPhone}
          type="tel"
          inputMode="tel"
          error={errors.phone ? t(errors.phone) : undefined}
        />
        <OwnerField
          label={t('onb.area')}
          hint={t('onb.areaHint')}
          value={area}
          onChange={setArea}
          error={errors.area ? t(errors.area) : undefined}
        />
        <OwnerField
          label={t('onb.city')}
          value={city}
          onChange={setCity}
          error={errors.city ? t(errors.city) : undefined}
        />
        <OwnerField
          label={t('onb.address')}
          value={addressLine}
          onChange={setAddressLine}
          error={errors.addressLine ? t(errors.addressLine) : undefined}
        />
        <OwnerField
          label={t('onb.about')}
          className="sm:col-span-2"
          value={about}
          onChange={setAbout}
          multiline
          error={errors.about ? t(errors.about) : undefined}
        />
      </div>

      <Button type="button" size="lg" onClick={save} disabled={pending} className="sm:self-start">
        {t('action.save')}
      </Button>
    </Section>
  )
}

/* ── the pin ────────────────────────────────────────────────────────────── */

function LocationSection({ salon }: { salon: SalonSettings }) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  // ⚠ lat is latitude, lng is longitude. See the comment on setSalonLocation in
  // lib/actions/salon.ts before you touch this line.
  const [pin, setPin] = useState<LatLng>(
    salon.lat !== null && salon.lng !== null
      ? { lat: salon.lat, lng: salon.lng }
      : { lat: SEED_CENTER.lat, lng: SEED_CENTER.lng },
  )

  function save() {
    startTransition(async () => {
      try {
        const result = await setSalonLocation({ salonId: salon.id, lat: pin.lat, lng: pin.lng })
        if (!result.ok) {
          toast.error(t(result.message))
          return
        }
        toast.success(t('set.saved'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <Section title={t('onb.pinTitle')} id="location">
      <PinDropMap value={pin} onChange={setPin} />
      <Button type="button" size="lg" onClick={save} disabled={pending} className="sm:self-start">
        {t('action.save')}
      </Button>
    </Section>
  )
}

/* ── booking behaviour ──────────────────────────────────────────────────── */

function BookingSection({ salon }: { salon: SalonSettings }) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  const [autoConfirm, setAutoConfirm] = useState(salon.autoConfirm)
  const [acceptsWalkins, setAcceptsWalkins] = useState(salon.acceptsWalkins)
  const [slotStepMin, setSlotStepMin] = useState<15 | 30>(salon.slotStepMin === 30 ? 30 : 15)
  const [bufferMin, setBufferMin] = useState(salon.bufferMin)
  const [minLeadMin, setMinLeadMin] = useState(salon.minLeadMin)

  function save() {
    startTransition(async () => {
      try {
        const result = await updateSalonSettings({
          salonId: salon.id,
          autoConfirm,
          acceptsWalkins,
          slotStepMin,
          bufferMin,
          minLeadMin,
        })
        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }
        setErrors({})
        toast.success(t('set.saved'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <Section title={t('set.title')}>
      <SwitchRow
        label={t('set.autoConfirm')}
        hint={t('set.autoConfirmHint')}
        checked={autoConfirm}
        onChange={setAutoConfirm}
        disabled={pending}
      />
      <SwitchRow
        label={t('set.acceptsWalkins')}
        hint={t('set.acceptsWalkinsHint')}
        checked={acceptsWalkins}
        onChange={setAcceptsWalkins}
        disabled={pending}
      />

      {/* 15 or 30 — two choices, so two buttons beat a dropdown. */}
      <div className="flex flex-col gap-1.5">
        <Label>{t('set.slotStep')}</Label>
        <div className="flex gap-2">
          {([15, 30] as const).map((step) => (
            <Button
              key={step}
              type="button"
              size="lg"
              variant={slotStepMin === step ? 'primary' : 'secondary'}
              aria-pressed={slotStepMin === step}
              disabled={pending}
              className="flex-1"
              onClick={() => setSlotStepMin(step)}
            >
              <span className="t-num">{step}</span>
              <span className="t-meta">{t('set.minutes')}</span>
            </Button>
          ))}
        </div>
        <p className="t-meta text-slate">{t('set.slotStepHint')}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <NumberStepper
            label={t('set.buffer')}
            value={bufferMin}
            onChange={setBufferMin}
            min={0}
            max={60}
            step={5}
            suffix={t('status.minUnit')}
            disabled={pending}
          />
          <p className="t-meta text-slate mt-1">{t('set.bufferHint')}</p>
          {errors.bufferMin ? (
            <p className="t-meta text-signal mt-1">{t(errors.bufferMin)}</p>
          ) : null}
        </div>

        <div className="min-w-0">
          <NumberStepper
            label={t('set.minLead')}
            value={minLeadMin}
            onChange={setMinLeadMin}
            min={0}
            max={240}
            step={15}
            suffix={t('status.minUnit')}
            disabled={pending}
          />
          <p className="t-meta text-slate mt-1">{t('set.minLeadHint')}</p>
          {errors.minLeadMin ? (
            <p className="t-meta text-signal mt-1">{t(errors.minLeadMin)}</p>
          ) : null}
        </div>
      </div>

      <Button type="button" size="lg" onClick={save} disabled={pending} className="sm:self-start">
        {t('action.save')}
      </Button>
    </Section>
  )
}

/* ── cover photo ────────────────────────────────────────────────────────── */

/**
 * The photo saves on its own, and that separation is the whole point.
 *
 * It used to be the last field of the booking-rules section, sharing that
 * section's single `Save changes`. So an owner whose cover URL was not on the
 * allowlist — a Facebook link, a Google Drive share, anything they actually had
 * to hand — could no longer change auto-confirm, walk-ins, slot step, buffer or
 * lead time. The save bailed before the transition even started, showed a toast
 * about a photo, and wrote nothing. Everything on the screen was working; it
 * simply refused to save, which is indistinguishable from broken.
 *
 * Now a rejected photo blocks exactly one thing: the photo.
 */
function CoverSection({ salon }: { salon: SalonSettings }) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<MessageKey | undefined>(undefined)
  const [coverImageUrl, setCoverImageUrl] = useState(salon.coverImageUrl ?? '')

  const problem = checkCoverUrl(coverImageUrl)
  const dirty = coverImageUrl.trim() !== (salon.coverImageUrl ?? '')

  function save() {
    // Checked here as well as on the server: a host `next/image` cannot render
    // does not degrade, it throws — and it would throw on the PUBLIC salon page,
    // where a customer, not the owner, is the one who finds out.
    if (problem !== null) {
      setError(problem === 'badUrl' ? 'set.coverBadUrl' : 'set.coverBadHost')
      toast.error(t(problem === 'badUrl' ? 'set.coverBadUrl' : 'set.coverBadHost'))
      return
    }

    startTransition(async () => {
      try {
        const result = await updateSalonCover({
          salonId: salon.id,
          coverImageUrl: coverImageUrl.trim() || null,
        })
        if (!result.ok) {
          setError(result.fields?.coverImageUrl ?? result.message)
          toast.error(t(result.message))
          return
        }
        setError(undefined)
        toast.success(t('set.saved'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <Section title={t('set.cover')}>
      <CoverField
        value={coverImageUrl}
        onChange={(value) => {
          setCoverImageUrl(value)
          setError(undefined)
        }}
        problem={problem}
        disabled={pending}
        error={error ? t(error) : undefined}
      />

      <Button
        type="button"
        size="lg"
        onClick={save}
        disabled={pending || !dirty}
        className="sm:self-start"
      >
        {t('action.save')}
      </Button>
    </Section>
  )
}

/* ── the cover field ────────────────────────────────────────────────────── */

/**
 * A URL field that shows you what you pasted.
 *
 * The old version was a bare text input, which meant the only way to find out
 * whether a link worked was to save it, open the public page, and look. The
 * preview is the same 16:9 box and the same `next/image` the customer's salon
 * header uses, so what an owner sees here is what a customer gets — including
 * the crop.
 *
 * The gradient placeholder is deliberate (v2 §6): a cover that is still loading
 * must never flash white behind the salon name.
 */
function CoverField({
  value,
  onChange,
  problem,
  disabled,
  error,
}: {
  value: string
  onChange: (next: string) => void
  problem: CoverProblem
  disabled?: boolean
  /** A server-side field error, already translated. */
  error?: string
}) {
  const t = useT()
  const id = useId()
  const [failed, setFailed] = useState(false)

  const trimmed = value.trim()
  const showPreview = trimmed.length > 0 && problem === null && !failed

  const message =
    error ??
    (problem === 'badUrl'
      ? t('set.coverBadUrl')
      : problem === 'badHost'
        ? t('set.coverBadHost')
        : failed
          ? t('set.coverFailed')
          : undefined)

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{t('set.cover')}</Label>

      <div
        className="border-line rounded-card relative aspect-video w-full overflow-hidden border"
        style={{ background: 'var(--gradient-ink)' }}
      >
        {showPreview ? (
          <Image
            key={trimmed}
            src={trimmed}
            alt={t('set.coverPreview')}
            fill
            sizes="(max-width: 42rem) 100vw, 42rem"
            className="object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="text-mirror flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
            <ImageOff aria-hidden className="size-6" />
            <p className="t-meta max-w-[32ch]">
              {trimmed.length === 0 ? t('set.coverEmpty') : (message ?? t('set.coverFailed'))}
            </p>
          </div>
        )}
      </div>

      <Input
        id={id}
        className="h-14"
        type="url"
        inputMode="url"
        value={value}
        disabled={disabled}
        placeholder="https://images.unsplash.com/…"
        aria-invalid={message ? true : undefined}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          setFailed(false)
          onChange(event.target.value)
        }}
      />

      <p id={`${id}-hint`} className="t-meta text-slate">
        {t('set.coverHosts')} {t('set.coverWide')}
      </p>

      {message ? <p className="t-meta text-signal">{message}</p> : null}

      {trimmed.length > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="text-signal self-start"
          disabled={disabled}
          onClick={() => {
            setFailed(false)
            onChange('')
          }}
        >
          {t('set.coverRemove')}
        </Button>
      ) : null}
    </div>
  )
}

/* ── bits ───────────────────────────────────────────────────────────────── */

function Section({
  title,
  id,
  children,
}: {
  title: string
  id?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="bento flex scroll-mt-24 flex-col gap-4 p-4 sm:p-6">
      <h2 className="t-h2">{title}</h2>
      {children}
    </section>
  )
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-14 items-center justify-between gap-3 select-none">
        <span className={cn('t-body min-w-0')}>{label}</span>
        <Switch
          checked={checked}
          disabled={disabled}
          aria-label={label}
          onCheckedChange={onChange}
        />
      </label>
      <p className="t-meta text-slate">{hint}</p>
    </div>
  )
}

export default SettingsForm
