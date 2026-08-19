'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'
import { DayChips } from '@/components/booking/DayChips'
import { SlotGrid } from '@/components/booking/SlotGrid'
import { ConfirmStep } from '@/components/booking/ConfirmStep'
import { ServicePicker, type ServiceOption } from '@/components/salon/ServicePicker'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { createBooking, joinWalkInQueue } from '@/lib/actions/booking'
import { BOOKING_HORIZON_DAYS } from '@/lib/availability/constants'
import type { SlotDay } from '@/lib/availability/types'
import type { MessageKey } from '@/lib/i18n'
import { useLocale } from '@/lib/i18n/client'
import { formatMoney } from '@/lib/utils/money'
import { addLocalDays, formatDateTime, minutesSinceLocalMidnight } from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * Three steps, one screen each, and the only wizard chrome is a labelled
 * progress rail (design-system §5.3): pick services → pick a time → confirm.
 *
 * From `lg` the same three steps become a two-pane: the choices on the left,
 * a running summary of the booking pinned on the right. A wizard in a narrow
 * centred column on a 1920px monitor makes the customer scroll to check what
 * they picked two steps ago; the panel simply never lets that question arise.
 * The floating bars that carry Continue on a phone are `lg:hidden` there,
 * because the panel already has the button.
 *
 * Each step's container carries `.rise` rather than a JS entrance: the flow is
 * server-rendered on arrival, and a JS stagger would put `opacity: 0` in the
 * HTML. A CSS keyframe replays on every step change for free, because each step
 * is a distinct element that mounts fresh.
 *
 * The two behaviours worth reading closely:
 *
 *  · SLOT_TAKEN is not an error screen. Someone else got there first, which is
 *    normal traffic on a busy Friday: toast the fact, refetch, and mark the
 *    nearest still-open time. Never a generic "Error".
 *  · An empty day is a fact plus a next action — "No slots left on this day."
 *    with [See tomorrow] and [Join walk-in queue]. Never a bare "no results".
 */

export type BookingSalon = {
  id: string
  slug: string
  name: string
  timezone: string
  bufferMin: number
  minLeadMin: number
  acceptsWalkins: boolean
}

export type BookingFlowProps = {
  salon: BookingSalon
  services: ServiceOption[]
  initialServiceIds: string[]
  /** Today in the SALON's timezone — the customer may be in another one. */
  todayLocalDate: string
  isLoggedIn: boolean
}

type Step = 1 | 2 | 3

const STEP_TITLE: Record<Step, MessageKey> = {
  1: 'book.step1',
  2: 'book.step2',
  3: 'book.step3',
}

/** The rail's own labels — short enough that three fit at 360px. */
const STEP_SHORT: Record<Step, MessageKey> = {
  1: 'book.stepShort1',
  2: 'book.stepShort2',
  3: 'book.stepShort3',
}

const STEPS: Step[] = [1, 2, 3]

const NOON_MIN = 12 * 60

/**
 * Where the flow actually is, not three dots you have to decode. Each segment
 * fills as it is cleared and carries its own name, so "what happens next" is
 * legible without tapping anything.
 */
function ProgressRail({ step, label }: { step: Step; label: string }) {
  const { t } = useLocale()

  return (
    <ol aria-label={label} className="flex gap-2">
      {STEPS.map((value) => {
        const done = value <= step
        return (
          <li
            key={value}
            aria-current={value === step ? 'step' : undefined}
            className="flex min-w-0 flex-1 flex-col gap-1.5"
          >
            <span
              aria-hidden
              className={cn(
                'h-1.5 rounded-pill transition-colors duration-200',
                done ? '' : 'bg-line',
              )}
              style={done ? { background: 'var(--gradient-brand)' } : undefined}
            />
            <span
              className={cn(
                't-print truncate',
                value === step ? 'text-enamel-ink' : 'text-slate',
              )}
            >
              {t(STEP_SHORT[value])}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function BookingFlow({
  salon,
  services,
  initialServiceIds,
  todayLocalDate,
  isLoggedIn,
}: BookingFlowProps) {
  const { t, n } = useLocale()
  const router = useRouter()

  const [step, setStep] = useState<Step>(initialServiceIds.length > 0 ? 2 : 1)
  const [selectedIds, setSelectedIds] = useState<string[]>(initialServiceIds)
  const [dayIndex, setDayIndex] = useState(0)
  const [slotTime, setSlotTime] = useState<string | null>(null)
  const [highlightTime, setHighlightTime] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [isPending, setPending] = useState(false)
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null)

  const days = useMemo(
    () =>
      Array.from({ length: BOOKING_HORIZON_DAYS }, (_, i) =>
        addLocalDays(todayLocalDate, i),
      ),
    [todayLocalDate],
  )
  const localDate = days[dayIndex]
  const serviceParam = selectedIds.join(',')

  const chosen = useMemo(
    () =>
      selectedIds
        .map((id) => services.find((service) => service.id === id))
        .filter((service): service is ServiceOption => service !== undefined),
    [selectedIds, services],
  )

  const slotsQuery = useQuery({
    queryKey: ['slots', salon.id, localDate, serviceParam],
    enabled: step >= 2 && selectedIds.length > 0,
    queryFn: async (): Promise<SlotDay> => {
      const response = await fetch(
        `/api/salons/${salon.id}/slots?date=${localDate}&serviceIds=${serviceParam}`,
        { cache: 'no-store' },
      )
      if (!response.ok) throw new Error(String(response.status))
      const payload = (await response.json()) as { day: SlotDay }
      return payload.day
    },
  })

  const day = slotsQuery.data
  const loginHref = `/login?next=${encodeURIComponent(
    `/salon/${salon.slug}/book?services=${serviceParam}`,
  )}`

  /* ── actions ──────────────────────────────────────────────────────────── */

  async function confirmBooking() {
    if (!slotTime) {
      setErrorKey('book.needSlot')
      return
    }
    setPending(true)
    setErrorKey(null)

    const result = await createBooking({
      salonId: salon.id,
      serviceIds: selectedIds,
      startsAt: slotTime,
      notes: notes.trim() || undefined,
    })

    setPending(false)

    if (result.ok) {
      toast.success(t('book.booked'), {
        description: t('book.bookedBody', { serial: n(result.serial) }),
      })
      router.push(`/serial/${result.appointmentId}`)
      return
    }

    if (result.code === 'SLOT_TAKEN') {
      // Expected traffic, not a failure: the database picked someone else.
      const taken = slotTime
      setSlotTime(null)
      setStep(2)
      toast.error(t('book.slotTaken'))
      const refreshed = await slotsQuery.refetch()
      setHighlightTime(
        nearestTo(refreshed.data?.slots.map((slot) => slot.time) ?? [], taken),
      )
      return
    }

    if (result.code === 'UNAUTHORISED') {
      router.push(loginHref)
      return
    }

    setErrorKey(result.message)
  }

  async function joinQueue() {
    setPending(true)
    setErrorKey(null)

    const result = await joinWalkInQueue({
      salonId: salon.id,
      serviceIds: selectedIds,
    })

    setPending(false)

    if (result.ok) {
      toast.success(t('book.booked'), {
        description: t('book.bookedBody', { serial: n(result.serial) }),
      })
      router.push(`/serial/${result.appointmentId}`)
      return
    }

    if (result.code === 'UNAUTHORISED') {
      router.push(loginHref)
      return
    }

    setErrorKey(result.message)
  }

  /* ── render ───────────────────────────────────────────────────────────── */

  function goToTime() {
    setErrorKey(null)
    setStep(2)
  }

  function goToConfirm() {
    if (slotTime) setStep(3)
    else setErrorKey('book.needSlot')
  }

  return (
    <div className="flex flex-col gap-5 pt-3 lg:pt-8">
      <div className="flex flex-col gap-3 lg:max-w-3xl">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('action.back')}
              onClick={() => setStep((current) => (current === 3 ? 2 : 1))}
            >
              <ArrowLeft aria-hidden />
            </Button>
          ) : null}

          <div className="min-w-0 flex-1">
            <h1 className="t-h1 text-ink truncate">{t(STEP_TITLE[step])}</h1>
            <p className="t-meta text-slate truncate">{salon.name}</p>
          </div>
        </div>

        {/* the only wizard chrome there is */}
        <ProgressRail step={step} label={t('book.step', { n: n(step) })} />
      </div>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-10">
        <div className="flex min-w-0 flex-col gap-5">
          {/* ── step 1 — services ───────────────────────────────────────────── */}
          {step === 1 ? (
            <div className="rise">
              <ServicePicker
                services={services}
                selectedIds={selectedIds}
                onChange={setSelectedIds}
                onContinue={goToTime}
                /* The summary panel on the right carries Continue from `lg`. */
                totalBarClassName="lg:hidden"
              />
            </div>
          ) : null}

          {/* ── step 2 — time ───────────────────────────────────────────────── */}
          {step === 2 ? (
            <div className="rise flex flex-col gap-4">
              <DayChips
                days={days}
                selected={localDate}
                timezone={salon.timezone}
                onSelect={(value) => {
                  setDayIndex(days.indexOf(value))
                  setSlotTime(null)
                  setHighlightTime(null)
                }}
              />

              {slotsQuery.isPending ? (
                <SlotSkeleton />
              ) : slotsQuery.isError ? (
                <ErrorState
                  title={t('book.slotsError')}
                  onRetry={() => void slotsQuery.refetch()}
                />
              ) : !day || day.slots.length === 0 ? (
                <EmptyState
                  title={day?.isClosed ? t('salon.closedToday') : t('book.noSlots')}
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      {dayIndex < days.length - 1 ? (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setDayIndex(dayIndex + 1)
                            setSlotTime(null)
                            setHighlightTime(null)
                          }}
                        >
                          {t('book.seeTomorrow')}
                        </Button>
                      ) : null}
                      {salon.acceptsWalkins ? (
                        <Button
                          type="button"
                          onClick={() => void joinQueue()}
                          disabled={isPending}
                        >
                          {t('book.joinWalkin')}
                        </Button>
                      ) : null}
                    </div>
                  }
                />
              ) : (
                <>
                  {dayIndex === 0 && !hasMorning(day, salon.timezone) ? (
                    <p className="t-meta text-slate">{t('book.noSlotsMorning')}</p>
                  ) : null}

                  <SlotGrid
                    slots={day.slots}
                    timezone={salon.timezone}
                    localDate={localDate}
                    selectedTime={slotTime}
                    highlightTime={highlightTime}
                    onSelect={(time) => {
                      setSlotTime(time)
                      setHighlightTime(null)
                      setErrorKey(null)
                    }}
                  />

                  {errorKey ? (
                    <p
                      role="alert"
                      className="bg-signal-soft text-signal-ink rounded-card t-body px-4 py-3"
                    >
                      {t(errorKey, { n: n(salon.minLeadMin) })}
                    </p>
                  ) : null}

                  {/* The continue bar floats above the tab bar so a long slot list
                  never buries the way forward. `--cust-dock` is published by
                  the customer shell — the tab bar's height on a phone, a plain
                  gutter from `lg`, where the panel owns the button anyway. */}
                  <div
                    className="glass rounded-tile sticky z-20 p-2 shadow-[var(--shadow-lg)] lg:hidden"
                    style={{
                      bottom:
                        'var(--cust-dock, calc(3.5rem + env(safe-area-inset-bottom) + 0.5rem))',
                    }}
                  >
                    <Button
                      type="button"
                      size="lg"
                      className="w-full"
                      disabled={!slotTime}
                      onClick={goToConfirm}
                    >
                      {t('action.continue')}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {/* ── step 3 — confirm ────────────────────────────────────────────── */}
          {step === 3 && slotTime ? (
            <div className="rise">
              <ConfirmStep
                services={chosen}
                startsAt={slotTime}
                timezone={salon.timezone}
                bufferMin={salon.bufferMin}
                minLeadMin={salon.minLeadMin}
                notes={notes}
                onNotesChange={setNotes}
                onBack={() => setStep(2)}
                onConfirm={() => void confirmBooking()}
                isPending={isPending}
                isLoggedIn={isLoggedIn}
                loginHref={loginHref}
                errorKey={errorKey}
              />
            </div>
          ) : null}
        </div>

        {/* ── the running summary ─────────────────────────────────────────
            Read-only at step 3: `ConfirmStep` already owns the one Confirm
            button, and two of them on one screen is a question, not a shortcut. */}
        {/* Scrolls inside itself: a long service list must never push Continue
            past the bottom of a sticky panel, where it cannot be reached. */}
        <aside
          aria-label={t('cust.bookSummary')}
          className="hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
        >
          <BookingSummary
            salonName={salon.name}
            services={chosen}
            bufferMin={salon.bufferMin}
            startsAt={slotTime}
            timezone={salon.timezone}
            step={step}
            onContinue={step === 1 ? goToTime : goToConfirm}
            canContinue={step === 1 ? selectedIds.length > 0 : slotTime !== null}
          />
        </aside>
      </div>
    </div>
  )
}

/**
 * What the customer has chosen so far, pinned beside the step they are on.
 *
 * Everything in here is a mirror of state that already exists — it invents no
 * price and sends nothing anywhere. The authoritative total is recomputed
 * server-side inside the booking transaction, and it is that one the ticket
 * prints.
 */
function BookingSummary({
  salonName,
  services,
  bufferMin,
  startsAt,
  timezone,
  step,
  onContinue,
  canContinue,
}: {
  salonName: string
  services: ServiceOption[]
  bufferMin: number
  startsAt: string | null
  timezone: string
  step: Step
  onContinue: () => void
  canContinue: boolean
}) {
  const { t, n, locale } = useLocale()

  const totalMinor = services.reduce((sum, service) => sum + service.priceMinor, 0)
  const totalMin =
    services.reduce((sum, service) => sum + service.durationMin, 0) +
    (services.length > 0 ? bufferMin : 0)

  return (
    <div className="bento flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="t-print text-slate">{t('cust.bookSummary')}</h2>
        <p className="t-h2 text-ink truncate">{salonName}</p>
      </div>

      <hr className="border-line border-t border-dashed" />

      {services.length === 0 ? (
        <p className="t-meta text-slate">{t('cust.bookNoServices')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {services.map((service) => (
            <li key={service.id} className="flex items-baseline justify-between gap-3">
              <span className="t-body text-ink min-w-0 truncate">
                {locale === 'bn' && service.nameBn ? service.nameBn : service.name}
              </span>
              <span className="t-num t-meta text-slate shrink-0">
                {formatMoney(service.priceMinor, locale)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="bg-mirror rounded-card flex flex-col gap-0.5 px-4 py-3">
        <span className="t-print text-slate">{t('book.chosenTime')}</span>
        <span className="t-body text-ink t-num truncate">
          {startsAt
            ? formatDateTime(new Date(startsAt), timezone, locale)
            : t('cust.bookNoTime')}
        </span>
      </div>

      {services.length > 0 ? (
        <>
          <div className="border-line flex items-baseline justify-between gap-3 border-t pt-3">
            <span className="t-print text-slate">{t('book.total')}</span>
            <span className="t-serial text-ink">{formatMoney(totalMinor, locale)}</span>
          </div>
          <p className="t-meta text-slate t-num">
            {t('salon.durationMin', { n: n(totalMin) })}
          </p>
        </>
      ) : null}

      {step < 3 ? (
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={!canContinue}
          onClick={onContinue}
        >
          {t('action.continue')}
        </Button>
      ) : null}

      <p className="t-meta text-slate">{t('book.payAtShop')}</p>
    </div>
  )
}

/** Skeleton, matched to the real grid so nothing shifts when the times land. */
function SlotSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      {[0, 1].map((band) => (
        <div key={band} className="flex flex-col gap-2">
          <span className="shimmer block h-3 w-24 rounded-[3px]" />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((pill) => (
              <span key={pill} className="shimmer rounded-ticket block h-12" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function hasMorning(day: SlotDay, timezone: string): boolean {
  return day.slots.some(
    (slot) =>
      minutesSinceLocalMidnight(new Date(slot.time), day.localDate, timezone) < NOON_MIN,
  )
}

/** The still-open time closest to the one that just got taken. */
function nearestTo(times: string[], target: string): string | null {
  if (times.length === 0) return null
  const goal = Date.parse(target)
  let best = times[0]
  let bestGap = Math.abs(Date.parse(best) - goal)
  for (const time of times.slice(1)) {
    const gap = Math.abs(Date.parse(time) - goal)
    if (gap < bestGap) {
      best = time
      bestGap = gap
    }
  }
  return best
}

export default BookingFlow
