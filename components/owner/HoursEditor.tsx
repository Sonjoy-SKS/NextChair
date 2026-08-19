'use client'

import { useState, useTransition, type CSSProperties } from 'react'
import { CopyPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { saveHours } from '@/lib/actions/salon'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * Seven rows, one per weekday. Weekday 0 = Sunday … 6 = Saturday, matching JS
 * `getDay()` and `salon_hours.weekday`.
 *
 * Hours are a wall clock plus a weekday, never a timestamp — that is what keeps
 * a shop that closes at 1 AM from spilling its bookings into the wrong day.
 * A closing time EARLIER than the opening time is therefore legal and the slot
 * engine handles it; only a zero-length day is rejected.
 *
 * DESKTOP. At `md` and up the seven cards become seven rows of one grid under a
 * shared heading strip, which is what a week of opening hours actually is. The
 * tracks are shared with the heading so the columns line up, and a CLOSED day
 * keeps its two time columns as a single spanning cell rather than collapsing
 * them — otherwise Friday's row was a different shape from Thursday's and the
 * week stopped being readable at a glance, which is the only reason to put it in
 * a grid at all.
 */

export type HoursRow = {
  weekday: number
  /** `HH:MM` — the `time` column's `HH:MM:SS` is trimmed by the page. */
  opensAt: string
  closesAt: string
  isClosed: boolean
}

const DAY_KEYS: MessageKey[] = [
  'hours.sun',
  'hours.mon',
  'hours.tue',
  'hours.wed',
  'hours.thu',
  'hours.fri',
  'hours.sat',
]

/**
 * ⚠ Entrances use the CSS `.rise` helper, not `<Stagger>`. The JS
 * primitive renders `opacity: 0` into the server HTML, so the list stayed
 * invisible until a bundle had downloaded and hydrated — on the mid-range
 * Android this product targets that is seconds of blank screen. Design-system
 * v2 §5: motion must never gate content; prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_STEP_MS = 60

/** Shared by the heading strip and every row. Change a track once. */
const ROW_GRID = 'md:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)_9rem_auto] md:gap-3'

export function HoursEditor({ salonId, hours }: { salonId: string; hours: HoursRow[] }) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [days, setDays] = useState<HoursRow[]>(hours)
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})

  function patch(index: number, next: Partial<HoursRow>) {
    setDays((previous) => previous.map((day, i) => (i === index ? { ...day, ...next } : day)))
    // Only this row's errors are stale. Wiping the whole map hid the fact that
    // Thursday was also wrong while the owner was fixing Wednesday.
    setErrors((previous) => {
      const prefix = `days.${index}.`
      const next: Record<string, MessageKey> = {}
      let removed = false
      for (const [key, value] of Object.entries(previous)) {
        if (key.startsWith(prefix)) removed = true
        else next[key] = value
      }
      return removed ? next : previous
    })
  }

  function copyToAll(index: number) {
    const source = days[index]
    setDays((previous) =>
      previous.map((day) => ({
        weekday: day.weekday,
        opensAt: source.opensAt,
        closesAt: source.closesAt,
        isClosed: source.isClosed,
      })),
    )
    setErrors({})
    toast.success(t('hours.copied'))
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await saveHours({ salonId, days })
        if (!result.ok) {
          setErrors(result.fields ?? {})
          toast.error(t(result.message))
          return
        }
        setErrors({})
        toast.success(t('hours.saved'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* aria-hidden: every control below still carries its own label, so
          announcing the column headings too would say each field name twice. */}
      <div
        aria-hidden="true"
        className={cn('t-print text-slate hidden px-4 md:grid', ROW_GRID)}
      >
        <span>{t('hours.day')}</span>
        <span>{t('hours.opens')}</span>
        <span>{t('hours.closes')}</span>
        <span>{t('hours.closed')}</span>
        <span />
      </div>

      <ul className="flex flex-col gap-3">
        {days.map((day, index) => {
          const error = errors[`days.${index}.closesAt`] ?? errors[`days.${index}.opensAt`]
          const dayName = t(DAY_KEYS[day.weekday])

          return (
            <li
              key={day.weekday}
              className={cn('bento rise grid gap-3 p-4 md:items-center', ROW_GRID)}
              style={{ '--stagger': `${index * STAGGER_STEP_MS}ms` } as CSSProperties}
            >
              <span className="t-h2 min-w-0 truncate">{dayName}</span>

              {day.isClosed ? (
                // Desktop only. On a phone the switch below already says
                // "Closed" an inch away; this cell exists so the WEEK grid keeps
                // five columns on every row instead of Friday having three.
                <span className="t-body text-signal-ink hidden min-h-14 items-center md:col-span-2 md:flex">
                  {t('hours.closed')}
                </span>
              ) : (
                <>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="t-meta text-slate md:sr-only">{t('hours.opens')}</span>
                    <Input
                      type="time"
                      className="t-num h-14"
                      value={day.opensAt}
                      disabled={pending}
                      aria-label={`${dayName} — ${t('hours.opens')}`}
                      aria-invalid={error ? true : undefined}
                      onChange={(event) => patch(index, { opensAt: event.target.value })}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="t-meta text-slate md:sr-only">{t('hours.closes')}</span>
                    <Input
                      type="time"
                      className="t-num h-14"
                      value={day.closesAt}
                      disabled={pending}
                      aria-label={`${dayName} — ${t('hours.closes')}`}
                      aria-invalid={error ? true : undefined}
                      onChange={(event) => patch(index, { closesAt: event.target.value })}
                    />
                  </div>
                </>
              )}

              <label className="flex min-h-14 items-center justify-between gap-2 select-none md:justify-start">
                <span className={cn('t-meta', day.isClosed ? 'text-signal-ink' : 'text-slate')}>
                  {t('hours.closed')}
                </span>
                <Switch
                  checked={day.isClosed}
                  disabled={pending}
                  aria-label={`${dayName} — ${t('hours.closed')}`}
                  onCheckedChange={(checked) => patch(index, { isClosed: checked })}
                />
              </label>

              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="justify-self-start md:px-4"
                disabled={pending}
                aria-label={`${dayName} — ${t('hours.copyToAll')}`}
                title={t('hours.copyToAll')}
                onClick={() => copyToAll(index)}
              >
                <CopyPlus aria-hidden />
                <span className="md:hidden">{t('hours.copyToAll')}</span>
              </Button>

              {error ? (
                <p className="t-meta text-signal md:col-span-5">{t(error)}</p>
              ) : null}
            </li>
          )
        })}
      </ul>

      <Button
        type="button"
        size="lg"
        className="md:self-start"
        onClick={save}
        disabled={pending}
      >
        {t('action.save')}
      </Button>
    </div>
  )
}

export default HoursEditor
