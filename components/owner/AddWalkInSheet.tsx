'use client'

import { useState, useTransition } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { BOARD_SECONDARY } from '@/components/owner/OwnerScreenHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { addWalkIn } from '@/lib/actions/queue'
import { useT } from '@/lib/i18n/client'
import type { BoardService } from '@/lib/owner/board'
import { formatMoney } from '@/lib/utils/money'
import { cn } from '@/lib/utils'

/**
 * `+ Add walk-in` → name + service chips + Add. Three taps, and no keyboard for
 * the service (design-system §5.5).
 *
 * The sheet sends only the service IDS. Price and duration are recomputed
 * server-side from the database inside the transaction — a client-sent price is
 * a free haircut (blueprint §11.4). The prices shown here are for the owner to
 * read, never for the server to trust.
 */

const OWNER_DIGITS = 'en' as const

export type AddWalkInSheetProps = {
  salonId: string
  services: BoardService[]
  acceptsWalkins: boolean
  /** Called after a successful add so the board refetches immediately. */
  onAdded: () => void
}

export function AddWalkInSheet({
  salonId,
  services,
  acceptsWalkins,
  onAdded,
}: AddWalkInSheetProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [pending, startTransition] = useTransition()

  // Both of these are facts with a next step, not disabled mystery buttons.
  // `slate` fails 4.5:1 against the board's ink ground; `slate-soft` is the
  // muted tone that survives it.
  if (!acceptsWalkins) {
    return <p className="t-meta text-slate-soft">{t('owner.walkinsOff')}</p>
  }
  if (services.length === 0) {
    return <p className="t-meta text-slate-soft">{t('owner.walkinNoServices')}</p>
  }

  const reset = () => {
    setName('')
    setPhone('')
    setPicked([])
  }

  const toggle = (id: string) => {
    setPicked((current) =>
      current.includes(id) ? current.filter((v) => v !== id) : [...current, id],
    )
  }

  const submit = () => {
    // ⚠ `pending` is checked HERE, not only on the button. The Add button is
    // disabled while a write is in flight, but Enter inside the name field
    // submits the surrounding `<form>` and never touches the button — which is
    // how one walk-in became three serials on a keyboard-equipped tablet.
    if (pending || name.trim().length === 0 || picked.length === 0) return
    startTransition(async () => {
      // ⚠ The one owner action in the app that had no catch. A returned
      // `{ ok: false }` was handled; a THROWN failure — the shop's connection
      // dropping mid-tap, which is the normal case here — rejected inside the
      // transition, so the sheet sat there with a dead Add button and no
      // message at all. Said out loud now, and the typed name is kept.
      try {
        const result = await addWalkIn(salonId, {
          customerName: name.trim(),
          customerPhone: phone.trim().length > 0 ? phone.trim() : undefined,
          serviceIds: picked,
        })

        if (!result.ok) {
          toast.error(t(result.message))
          return
        }

        toast.success(t('owner.walkinAdded', { serial: result.serial }))
        reset()
        setOpen(false)
        onAdded()
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  const totalMinor = services
    .filter((s) => picked.includes(s.id))
    .reduce((total, s) => total + s.priceMinor, 0)
  const totalMin = services
    .filter((s) => picked.includes(s.id))
    .reduce((total, s) => total + s.durationMin, 0)

  return (
    <>
      <Button
        size="xl"
        variant="secondary"
        onClick={() => setOpen(true)}
        className={cn(BOARD_SECONDARY, 'w-full uppercase tracking-[0.08em]')}
      >
        <Plus aria-hidden />
        {t('owner.addWalkin')}
      </Button>

      <Sheet
        open={open}
        onOpenChange={(next: boolean) => {
          setOpen(next)
          if (!next) reset()
        }}
      >
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto">
          {/* The panel is full-bleed at the bottom of the screen; its CONTENT is
              not. Three short fields stretched across a 1920px wall tablet is a
              form nobody can follow. */}
          <SheetHeader className="mx-auto w-full max-w-2xl">
            <SheetTitle>{t('owner.addWalkin')}</SheetTitle>
            <SheetDescription>{t('owner.walkinPickService')}</SheetDescription>
          </SheetHeader>

          <form
            className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="walkin-name" className="t-meta text-slate">
                {t('owner.walkinName')}
              </label>
              <Input
                id="walkin-name"
                className="h-14"
                value={name}
                autoComplete="off"
                placeholder={t('owner.walkinNamePlaceholder')}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="walkin-phone" className="t-meta text-slate">
                {t('owner.walkinPhone')}
              </label>
              <Input
                id="walkin-phone"
                className="h-14"
                type="tel"
                inputMode="tel"
                value={phone}
                autoComplete="off"
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="t-meta text-slate mb-1.5">
                {t('owner.walkinPickService')}
              </legend>
              <div className="flex flex-wrap gap-2">
                {services.map((service) => {
                  const selected = picked.includes(service.id)
                  return (
                    <button
                      key={service.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggle(service.id)}
                      className={cn(
                        't-body flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-[var(--radius-card)] border px-4 py-2 transition-colors duration-150',
                        selected
                          ? 'border-enamel bg-enamel text-chalk'
                          : 'border-line bg-chalk text-ink hover:bg-mirror',
                      )}
                    >
                      <span className="font-medium">{service.name}</span>
                      <span className={cn('t-meta', selected ? 'text-mirror' : 'text-slate')}>
                        <span className="t-num">
                          {t('salon.durationMin', { n: service.durationMin })}
                        </span>
                        {' · '}
                        <span className="t-num">
                          {formatMoney(service.priceMinor, OWNER_DIGITS)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          </form>

          <SheetFooter className="mx-auto w-full max-w-2xl">
            {picked.length > 0 ? (
              <p className="t-meta text-slate tabular">
                {t(picked.length === 1 ? 'salon.selected' : 'salon.selectedPlural', {
                  n: picked.length,
                  min: totalMin,
                  price: formatMoney(totalMinor, OWNER_DIGITS),
                })}
              </p>
            ) : null}

            <Button
              size="lg"
              variant="primary"
              disabled={pending || name.trim().length === 0 || picked.length === 0}
              onClick={submit}
            >
              {t('action.add')}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}

export default AddWalkInSheet
