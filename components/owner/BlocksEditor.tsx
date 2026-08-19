'use client'

import { CalendarOff, Plus, Trash2 } from 'lucide-react'
import { useState, useTransition, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { Collapse } from '@/components/motion'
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
import { Switch } from '@/components/ui/switch'
import { createBlock, deleteBlock } from '@/lib/actions/block'
import { useT } from '@/lib/i18n/client'
import type { MessageKey, Translator } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { formatDayLabel, formatWallClock } from '@/lib/utils/time'
import { BLOCK_REASONS, type BlockReason } from '@/lib/validation/block'

/**
 * Declaring a break, a lunch, leave, or a dead machine.
 *
 * The `blocks` table has existed since the first migration and the slot engine
 * has always subtracted it from every chair's free intervals — but until this
 * component there was no way for an owner to write one, so the entire feature
 * was unreachable outside the seed. This is that missing half.
 *
 * It lives on /dashboard/hours rather than the calendar because it is the same
 * job as opening hours: saying when the shop is not taking work. The difference
 * is that hours repeat weekly and a block is one specific afternoon.
 *
 * ⚠ Everything here is a WALL CLOCK on a salon-local date. The action converts
 * it with `salon.timezone`; nothing on the client builds an instant, because a
 * shop phone with a wrong clock would otherwise book lunch at 3 AM.
 *
 * Digits stay Latin — this is the owner's working screen (design-system §3).
 */

const OWNER_DIGITS = 'en' as const

/**
 * A preset is stored as its slug so it renders in the reader's language;
 * `other` stores the owner's own words. Anything unrecognised — the seed's
 * `'Jumma prayer'`, a row from before this screen — falls through as raw text
 * rather than being shown as a missing key.
 */
const REASON_KEYS: Record<BlockReason, MessageKey> = {
  lunch: 'blk.reasonLunch',
  break: 'blk.reasonBreak',
  leave: 'blk.reasonLeave',
  maintenance: 'blk.reasonMaintenance',
  other: 'blk.reasonOther',
}

function isPresetReason(value: string): value is BlockReason {
  return (BLOCK_REASONS as readonly string[]).includes(value)
}

function reasonLabel(t: Translator, reason: string | null): string {
  if (!reason) return t('blk.reasonBreak')
  return isPresetReason(reason) ? t(REASON_KEYS[reason]) : reason
}

/** One upcoming block, already resolved into salon-local wall clock by the page. */
export type BlockRow = {
  id: string
  staffId: string | null
  staffName: string | null
  /** `YYYY-MM-DD`, salon-local. */
  localDate: string
  /** `HH:MM`, salon-local. `endsAt` may read `00:00` on an all-day row. */
  startsAt: string
  endsAt: string
  allDay: boolean
  reason: string | null
}

export type BlocksEditorProps = {
  salonId: string
  timezone: string
  /** `YYYY-MM-DD`, salon-local — the floor for the date field. */
  todayLocalDate: string
  blocks: BlockRow[]
  /** Active chairs, for "applies to". */
  chairs: { id: string; name: string }[]
}

/**
 * ⚠ Entrances use the CSS `.rise` helper, not `<Stagger>`. The JS
 * primitive renders `opacity: 0` into the server HTML, so the list stayed
 * invisible until a bundle had downloaded and hydrated — on the mid-range
 * Android this product targets that is seconds of blank screen. Design-system
 * v2 §5: motion must never gate content; prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_STEP_MS = 60

const ALL_CHAIRS = 'all'
const STAGGER_CAP = 8

export function BlocksEditor({
  salonId,
  timezone,
  todayLocalDate,
  blocks,
  chairs,
}: BlocksEditorProps) {
  const t = useT()
  const [adding, setAdding] = useState(false)

  return (
    <section className="bento flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="t-h2">{t('blk.title')}</h2>
        <p className="t-meta text-slate max-w-[52ch]">{t('blk.body')}</p>
      </div>

      {blocks.length === 0 ? (
        <p className="t-body text-slate border-line rounded-card flex items-center gap-2 border border-dashed px-3 py-4">
          <CalendarOff aria-hidden className="text-slate size-4 shrink-0" />
          {t('blk.empty')}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="t-print text-slate">{t('blk.upcoming', { n: blocks.length })}</h3>
          <ul className="flex flex-col">
            {blocks.map((block, index) => (
              <li
                key={block.id}
                className="border-line rise border-b last:border-b-0"
                style={
                  {
                    '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                  } as CSSProperties
                }
              >
                <BlockRowView
                  block={block}
                  salonId={salonId}
                  timezone={timezone}
                  label={reasonLabel(t, block.reason)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {adding ? null : (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="self-start"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden />
          {t('blk.add')}
        </Button>
      )}

      <Collapse open={adding}>
        {adding ? (
          <NewBlockForm
            salonId={salonId}
            todayLocalDate={todayLocalDate}
            chairs={chairs}
            onDone={() => setAdding(false)}
            onCancel={() => setAdding(false)}
          />
        ) : null}
      </Collapse>
    </section>
  )
}

/* ── one upcoming block ─────────────────────────────────────────────────── */

function BlockRowView({
  block,
  salonId,
  timezone,
  label,
}: {
  block: BlockRow
  salonId: string
  timezone: string
  label: string
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  const day = formatDayLabel(block.localDate, timezone, OWNER_DIGITS)
  const when = block.allDay
    ? t('blk.allDayRange')
    : `${formatWallClock(block.startsAt, OWNER_DIGITS)} – ${formatWallClock(block.endsAt, OWNER_DIGITS)}`

  function remove() {
    startTransition(async () => {
      try {
        const result = await deleteBlock({ salonId, blockId: block.id })
        if (!result.ok) {
          toast.error(t(result.message))
          return
        }
        toast.success(t('blk.removed'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="t-body text-ink tabular">
          <span className="t-num">{day}</span>
          {' · '}
          <span className="t-num">{when}</span>
        </span>
        <span className="t-meta text-slate truncate">
          {label}
          {' · '}
          {block.staffName ?? t('blk.wholeSalon')}
        </span>
      </div>

      {/* 56px, not 40px — the owner tap-target floor is not waived for a
          destructive control tucked at the end of a row. */}
      <Button
        type="button"
        variant="ghost"
        size="lg"
        className="text-signal shrink-0 px-4"
        disabled={pending}
        aria-label={t('blk.removeLabel', { reason: label, date: day })}
        onClick={remove}
      >
        <Trash2 aria-hidden />
        {t('blk.remove')}
      </Button>
    </div>
  )
}

/* ── the new block ──────────────────────────────────────────────────────── */

function NewBlockForm({
  salonId,
  todayLocalDate,
  chairs,
  onDone,
  onCancel,
}: {
  salonId: string
  todayLocalDate: string
  chairs: { id: string; name: string }[]
  onDone: () => void
  onCancel: () => void
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  const [reason, setReason] = useState<BlockReason>('lunch')
  const [note, setNote] = useState('')
  const [localDate, setLocalDate] = useState(todayLocalDate)
  const [allDay, setAllDay] = useState(false)
  const [startsAt, setStartsAt] = useState('13:00')
  const [endsAt, setEndsAt] = useState('14:00')
  const [target, setTarget] = useState<string>(ALL_CHAIRS)

  const chairItems: Record<string, string> = {
    [ALL_CHAIRS]: t('blk.allChairs'),
    ...Object.fromEntries(chairs.map((c) => [c.id, c.name])),
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await createBlock({
          salonId,
          staffId: target === ALL_CHAIRS ? null : target,
          localDate,
          allDay,
          startsAt,
          endsAt,
          reason,
          note: reason === 'other' ? note : null,
        })

        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }

        setErrors({})
        // The block is written either way — an owner saying "I am at lunch" is
        // stating a fact, not asking. But bookings already inside that window
        // stay on the board, and somebody has to move them.
        if (result.conflicts > 0) {
          toast.warning(
            t(result.conflicts === 1 ? 'blk.conflict' : 'blk.conflictPlural', {
              n: result.conflicts,
            }),
          )
        } else {
          toast.success(t('blk.added'))
        }
        onDone()
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="border-line bg-mirror rounded-card mt-1 flex flex-col gap-4 border p-3">
      {/* Reason first — it is the only field with a sensible default and it
          changes what the rest of the form means. */}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="t-meta text-slate mb-1.5">{t('blk.reason')}</legend>
        <div className="flex flex-wrap gap-2">
          {BLOCK_REASONS.map((value) => {
            const selected = reason === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                disabled={pending}
                onClick={() => setReason(value)}
                className={cn(
                  't-body rounded-pill flex min-h-14 items-center border px-4 transition-colors duration-150',
                  selected
                    ? 'border-enamel bg-enamel text-chalk'
                    : 'border-line bg-chalk text-ink hover:bg-mirror',
                )}
              >
                {t(REASON_KEYS[value])}
              </button>
            )
          })}
        </div>
      </fieldset>

      {reason === 'other' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="block-note">{t('blk.note')}</Label>
          <Input
            id="block-note"
            className="h-14"
            value={note}
            disabled={pending}
            placeholder={t('blk.notePlaceholder')}
            aria-invalid={errors.note ? true : undefined}
            onChange={(event) => setNote(event.target.value)}
          />
          {errors.note ? <p className="t-meta text-signal">{t(errors.note)}</p> : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="block-date">{t('blk.date')}</Label>
          <Input
            id="block-date"
            type="date"
            className="t-num h-14"
            value={localDate}
            min={todayLocalDate}
            disabled={pending}
            aria-invalid={errors.localDate ? true : undefined}
            onChange={(event) => setLocalDate(event.target.value)}
          />
          {errors.localDate ? (
            <p className="t-meta text-signal">{t(errors.localDate)}</p>
          ) : null}
        </div>

        <label className="flex min-h-14 items-center justify-between gap-3 select-none sm:mt-auto">
          <span className="t-body min-w-0">{t('blk.allDay')}</span>
          <Switch
            checked={allDay}
            disabled={pending}
            aria-label={t('blk.allDay')}
            onCheckedChange={setAllDay}
          />
        </label>

        {allDay ? null : (
          <>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="block-from">{t('blk.from')}</Label>
              <Input
                id="block-from"
                type="time"
                className="t-num h-14"
                value={startsAt}
                disabled={pending}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="block-to">{t('blk.to')}</Label>
              <Input
                id="block-to"
                type="time"
                className="t-num h-14"
                value={endsAt}
                disabled={pending}
                aria-invalid={errors.endsAt ? true : undefined}
                onChange={(event) => setEndsAt(event.target.value)}
              />
            </div>
            {errors.endsAt ? (
              <p className="t-meta text-signal sm:col-span-2">{t(errors.endsAt)}</p>
            ) : null}
          </>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>{t('blk.chair')}</Label>
        <Select
          value={target}
          items={chairItems}
          disabled={pending}
          onValueChange={(next) => {
            if (next) setTarget(next)
          }}
        >
          <SelectTrigger className="h-14!" aria-label={t('blk.chair')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CHAIRS}>{t('blk.allChairs')}</SelectItem>
            {chairs.map((chair) => (
              <SelectItem key={chair.id} value={chair.id}>
                {chair.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.staffId ? <p className="t-meta text-signal">{t(errors.staffId)}</p> : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="lg"
          onClick={save}
          disabled={pending || (reason === 'other' && note.trim().length === 0)}
        >
          {t('action.add')}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={pending}>
          {t('action.cancel')}
        </Button>
      </div>
    </div>
  )
}

export default BlocksEditor
