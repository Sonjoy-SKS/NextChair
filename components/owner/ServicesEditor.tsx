'use client'

import { EyeOff, Plus, Scissors } from 'lucide-react'
import { useState, useTransition, type CSSProperties, type ReactNode } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/EmptyState'
import { NumberStepper } from '@/components/owner/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createService, setServiceActive, updateService } from '@/lib/actions/service'
import type { ServiceCategory } from '@/lib/db/schema'
import { useT } from '@/lib/i18n/client'
import type { MessageKey, Translator } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { formatMoney, minorToTaka, takaToMinor, TAKA } from '@/lib/utils/money'

/**
 * Inline editing, no modal per field (design-system §5.6). Each row keeps its
 * own draft and only shows `Save changes` once something actually changed, so
 * nothing is written behind the owner's back while they are still typing.
 *
 * ⚠ "Remove" is `isActive = false` and the row moves into the collapsed
 * **Hidden services** group with an Undo. There is no delete — `appointment_items`
 * points at these rows and a hard delete would corrupt history (blueprint §11.3).
 *
 * ⚠ Editing a price cannot change what a past appointment cost. The price and
 * duration on an appointment are SNAPSHOTS in `appointment_items`, written once
 * at booking time; nothing on this screen writes to that table.
 *
 * ⚠ `nameBn` is EDITABLE here. It used to be passed straight through on update
 * and hardcoded to null on create, which meant a Bangla service name could only
 * ever arrive from the seed — half the customer base reading the app in Bangla
 * and no owner able to give them a Bangla menu.
 */

export type ServiceRow = {
  id: string
  name: string
  nameBn: string | null
  durationMin: number
  priceMinor: number
  category: ServiceCategory
  isActive: boolean
}

const CATEGORY_KEYS: Record<ServiceCategory, MessageKey> = {
  hair: 'svc.catHair',
  beard: 'svc.catBeard',
  facial: 'svc.catFacial',
  color: 'svc.catColor',
  spa: 'svc.catSpa',
  other: 'svc.catOther',
}

const CATEGORIES = Object.keys(CATEGORY_KEYS) as ServiceCategory[]

function categoryItems(t: Translator): Record<string, string> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, t(CATEGORY_KEYS[c])]))
}

const DURATION = { min: 5, max: 480, step: 5 }
const PRICE_TAKA = { min: 0, max: 50_000, step: 10 }
/**
 * ⚠ Entrances use the CSS `.rise` helper, not `<Stagger>`. The JS
 * primitive renders `opacity: 0` into the server HTML, so the list stayed
 * invisible until a bundle had downloaded and hydrated — on the mid-range
 * Android this product targets that is seconds of blank screen. Design-system
 * v2 §5: motion must never gate content; prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_STEP_MS = 60

const STAGGER_CAP = 8

/**
 * The desktop shape. Below `xl` a service is a stacked card; at `xl` and up the
 * same fields lay out as one table row under a shared heading strip, which is
 * the only way twenty services are scannable on a laptop.
 *
 * ⚠ The actions track is a FIXED width, not `auto`. `Save changes` only exists
 * on a dirty row, and an auto track meant every edited row was a different
 * shape from the rows above and below it — the columns visibly jumped as you
 * typed. Reserving the space costs 16rem of empty pixels and buys a table that
 * holds still.
 *
 * Both the heading strip and every row read from this one string. If you change
 * a track, you change it once.
 */
const ROW_GRID =
  'xl:grid-cols-[minmax(10rem,1.6fr)_10.5rem_10.5rem_minmax(7rem,1fr)_16rem] xl:gap-4'

export function ServicesEditor({
  salonId,
  services,
}: {
  salonId: string
  services: ServiceRow[]
}) {
  const t = useT()
  const [adding, setAdding] = useState(false)

  const active = services.filter((s) => s.isActive)
  const hidden = services.filter((s) => !s.isActive)

  return (
    <div className="flex flex-col gap-4">
      {active.length === 0 && !adding ? (
        <div className="bento">
          <EmptyState
            icon={<Scissors className="size-5" aria-hidden />}
            title={t('svc.empty')}
            action={
              <Button type="button" size="lg" onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                {t('svc.add')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <TableHead />
          <ul className="flex flex-col gap-3">
            {active.map((service, index) => (
              <li
                key={service.id}
                className="rise"
                style={
                  {
                    '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                  } as CSSProperties
                }
              >
                <ServiceCard salonId={salonId} service={service} />
              </li>
            ))}
          </ul>
        </>
      )}

      {adding ? (
        <NewServiceCard
          salonId={salonId}
          onDone={() => setAdding(false)}
          onCancel={() => setAdding(false)}
        />
      ) : active.length > 0 ? (
        <Button type="button" variant="secondary" size="lg" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t('svc.add')}
        </Button>
      ) : null}

      {hidden.length > 0 ? (
        <details className="bento">
          <summary className="t-h2 flex min-h-14 cursor-pointer list-none items-center px-4">
            {t('svc.hidden', { n: hidden.length })}
          </summary>
          <div className="border-line border-t px-4 py-3">
            <p className="t-meta text-slate">{t('svc.hiddenNote')}</p>
            <ul className="mt-2 flex flex-col">
              {hidden.map((service) => (
                <li
                  key={service.id}
                  className="border-line flex min-h-14 flex-wrap items-center gap-2 border-b py-2 last:border-b-0"
                >
                  <span className="t-body min-w-0 flex-1 truncate">{service.name}</span>
                  <span className="t-num text-slate shrink-0 text-sm">
                    {formatMoney(service.priceMinor)}
                  </span>
                  <RestoreButton salonId={salonId} serviceId={service.id} />
                </li>
              ))}
            </ul>
          </div>
        </details>
      ) : null}
    </div>
  )
}

/* ── the wide-screen heading strip ──────────────────────────────────────── */

/**
 * `aria-hidden` on purpose. Every control below still carries its own label —
 * the `NumberStepper` labels are only visually hidden at `xl`, never removed —
 * so announcing these headings too would read each field's name twice.
 */
function TableHead() {
  const t = useT()
  return (
    <div
      aria-hidden="true"
      className={cn('t-print text-slate hidden px-4 xl:grid', ROW_GRID)}
    >
      <span>{t('svc.name')}</span>
      <span>{t('svc.duration')}</span>
      <span>{t('svc.price')}</span>
      <span>{t('svc.category')}</span>
      <span>{t('svc.actions')}</span>
    </div>
  )
}

/* ── one existing row ───────────────────────────────────────────────────── */

function ServiceCard({ salonId, service }: { salonId: string; service: ServiceRow }) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  const [name, setName] = useState(service.name)
  const [nameBn, setNameBn] = useState(service.nameBn ?? '')
  const [durationMin, setDurationMin] = useState(service.durationMin)
  const [priceTaka, setPriceTaka] = useState(minorToTaka(service.priceMinor))
  const [category, setCategory] = useState<ServiceCategory>(service.category)

  const dirty =
    name !== service.name ||
    nameBn.trim() !== (service.nameBn ?? '') ||
    durationMin !== service.durationMin ||
    takaToMinor(priceTaka) !== service.priceMinor ||
    category !== service.category

  function save() {
    startTransition(async () => {
      try {
        const result = await updateService({
          salonId,
          serviceId: service.id,
          name,
          // Empty string means "no Bangla name", which the schema normalises to
          // null. It must not be stored as `''` or the customer menu would show
          // a blank row to every Bangla reader.
          nameBn: nameBn.trim() || null,
          durationMin,
          // Taka in the UI, paisa in the DB. Never a float in between.
          priceMinor: takaToMinor(priceTaka),
          category,
        })
        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }
        setErrors({})
        toast.success(t('svc.updated'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  function hide() {
    startTransition(async () => {
      try {
        const result = await setServiceActive({ salonId, serviceId: service.id, isActive: false })
        if (!result.ok) {
          toast.error(t(result.message))
          return
        }
        toast.success(t('svc.hiddenToast'), {
          description: t('svc.hiddenNote'),
          action: {
            label: t('action.undo'),
            onClick: () => {
              void setServiceActive({ salonId, serviceId: service.id, isActive: true })
            },
          },
        })
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <ServiceFields
      name={name}
      onName={setName}
      nameBn={nameBn}
      onNameBn={setNameBn}
      durationMin={durationMin}
      onDuration={setDurationMin}
      priceTaka={priceTaka}
      onPrice={setPriceTaka}
      category={category}
      onCategory={setCategory}
      errors={errors}
      disabled={pending}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <Button type="button" size="lg" onClick={save} disabled={pending}>
              {t('action.save')}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="text-signal ml-auto px-4"
            onClick={hide}
            disabled={pending}
          >
            <EyeOff aria-hidden />
            {t('svc.hide')}
          </Button>
        </div>
      }
    />
  )
}

/* ── the new row ────────────────────────────────────────────────────────── */

function NewServiceCard({
  salonId,
  onDone,
  onCancel,
}: {
  salonId: string
  onDone: () => void
  onCancel: () => void
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  const [name, setName] = useState('')
  const [nameBn, setNameBn] = useState('')
  const [durationMin, setDurationMin] = useState(30)
  const [priceTaka, setPriceTaka] = useState(250)
  const [category, setCategory] = useState<ServiceCategory>('hair')

  function save() {
    startTransition(async () => {
      try {
        const result = await createService({
          salonId,
          name,
          nameBn: nameBn.trim() || null,
          durationMin,
          priceMinor: takaToMinor(priceTaka),
          category,
        })
        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }
        setErrors({})
        toast.success(t('svc.added'))
        onDone()
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <ServiceFields
      name={name}
      onName={setName}
      nameBn={nameBn}
      onNameBn={setNameBn}
      durationMin={durationMin}
      onDuration={setDurationMin}
      priceTaka={priceTaka}
      onPrice={setPriceTaka}
      category={category}
      onCategory={setCategory}
      errors={errors}
      disabled={pending}
      autoFocus
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="lg" onClick={save} disabled={pending}>
            {t('action.add')}
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={pending}>
            {t('action.cancel')}
          </Button>
        </div>
      }
    />
  )
}

/* ── the shared field block ─────────────────────────────────────────────── */

function ServiceFields({
  name,
  onName,
  nameBn,
  onNameBn,
  durationMin,
  onDuration,
  priceTaka,
  onPrice,
  category,
  onCategory,
  errors,
  disabled,
  autoFocus,
  footer,
}: {
  name: string
  onName: (next: string) => void
  nameBn: string
  onNameBn: (next: string) => void
  durationMin: number
  onDuration: (next: number) => void
  priceTaka: number
  onPrice: (next: number) => void
  category: ServiceCategory
  onCategory: (next: ServiceCategory) => void
  errors: Record<string, MessageKey>
  disabled?: boolean
  autoFocus?: boolean
  footer: ReactNode
}) {
  const t = useT()

  return (
    <div className={cn('bento grid gap-3 p-4 xl:items-end', ROW_GRID)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Input
          className="h-14"
          value={name}
          autoFocus={autoFocus}
          disabled={disabled}
          aria-label={t('svc.name')}
          aria-invalid={errors.name ? true : undefined}
          placeholder={t('svc.namePlaceholder')}
          onChange={(event) => onName(event.target.value)}
        />
        {errors.name ? <p className="t-meta text-signal">{t(errors.name)}</p> : null}

        {/* The Bangla menu. Optional, and empty means "use the English name". */}
        <Input
          className="h-14"
          value={nameBn}
          lang="bn"
          disabled={disabled}
          aria-label={t('svc.nameBn')}
          aria-invalid={errors.nameBn ? true : undefined}
          placeholder={t('svc.nameBnPlaceholder')}
          onChange={(event) => onNameBn(event.target.value)}
        />
        {/* The hint is a sentence, and a sentence in a 10rem table cell is six
            lines. The placeholder carries it on the wide layout. */}
        <p className="t-meta text-slate xl:hidden">{t('svc.nameBnHint')}</p>
        {errors.nameBn ? <p className="t-meta text-signal">{t(errors.nameBn)}</p> : null}
      </div>

      <div className="min-w-0">
        <NumberStepper
          label={t('svc.duration')}
          labelClassName="xl:sr-only"
          value={durationMin}
          onChange={onDuration}
          min={DURATION.min}
          max={DURATION.max}
          step={DURATION.step}
          suffix={t('status.minUnit')}
          disabled={disabled}
        />
        {errors.durationMin ? (
          <p className="t-meta text-signal mt-1">{t(errors.durationMin)}</p>
        ) : null}
      </div>

      <div className="min-w-0">
        <NumberStepper
          label={t('svc.price')}
          labelClassName="xl:sr-only"
          value={priceTaka}
          onChange={onPrice}
          min={PRICE_TAKA.min}
          max={PRICE_TAKA.max}
          step={PRICE_TAKA.step}
          suffix={TAKA}
          disabled={disabled}
        />
        {errors.priceMinor ? (
          <p className="t-meta text-signal mt-1">{t(errors.priceMinor)}</p>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label className="xl:sr-only">{t('svc.category')}</Label>
        <Select
          value={category}
          items={categoryItems(t)}
          disabled={disabled}
          onValueChange={(next) => {
            if (next) onCategory(next)
          }}
        >
          <SelectTrigger className="h-14!" aria-label={t('svc.category')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(CATEGORY_KEYS[value])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="min-w-0">{footer}</div>
    </div>
  )
}

/* ── undo from the hidden group ─────────────────────────────────────────── */

function RestoreButton({ salonId, serviceId }: { salonId: string; serviceId: string }) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  return (
    // 56px, not 40px — the owner tap-target floor applies to the tidy-up
    // controls too, and `size="sm"` here was 40.
    <Button
      type="button"
      variant="secondary"
      size="lg"
      className="shrink-0"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const result = await setServiceActive({ salonId, serviceId, isActive: true })
            if (!result.ok) {
              toast.error(t(result.message))
              return
            }
            toast.success(t('svc.restoredToast'))
          } catch {
            toast.error(t('err.network'))
          }
        })
      }
    >
      {t('svc.restore')}
    </Button>
  )
}

export default ServicesEditor
