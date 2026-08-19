'use client'

import Link from 'next/link'
import { useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { EmptyState } from '@/components/common/EmptyState'
import { Pressable } from '@/components/motion'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cancelBySalon } from '@/lib/actions/queue'
import { useT } from '@/lib/i18n/client'
import type { BoardAppointment, DayColumn, DayData } from '@/lib/owner/board'
import type { AppointmentStatus } from '@/lib/db/schema'
import type { MessageKey } from '@/lib/i18n'
import { formatMoney } from '@/lib/utils/money'
import {
  addLocalDays,
  formatClock,
  formatDayLabel,
  formatWallClock,
  minutesSinceLocalMidnight,
  minutesToTime,
} from '@/lib/utils/time'
import { cn } from '@/lib/utils'

/**
 * The day view (`/dashboard/calendar`) — one column per chair, tap to open, no
 * drag.
 *
 * TWO LAYOUTS, ONE DATA SHAPE:
 *
 *   below `lg` · a rail of chair columns, tiles in booking order. A touch
 *     screen, so every tile is a 56px target and there is no proportional
 *     geometry to mis-tap.
 *   `lg` and up · a REAL TIME GRID — hour rules, a sticky hour gutter, a sticky
 *     chair header, blocks positioned and sized by their actual start and
 *     duration, and a live "now" rule on today. The old horizontal snap-scroll
 *     list was the phone layout stretched across a laptop: it could not show
 *     that the 11:00 gap is an hour wide and the 2:00 one is ten minutes, which
 *     is the single question a day view exists to answer.
 *
 * Deliberately a LIGHTER screen than the today board. The board is dark because
 * it is read from three metres away while working; this one is read leaning
 * over the counter, and it is where the actions that do NOT belong on the board
 * live — cancelling a booking is one of them, and it sits behind a confirm step
 * because it is destructive (design-system §6).
 *
 * No drag-to-reschedule: moving an appointment means moving a chair-hour that
 * the exclusion constraint is guarding, and a fat-fingered drag on a phone is a
 * silent double-booking attempt. Tap to open is the honest interaction.
 */

const OWNER_DIGITS = 'en' as const

/** Only these two are still the salon's to cancel (blueprint §6.6). */
const CANCELLABLE: AppointmentStatus[] = ['pending', 'confirmed']

/**
 * ⚠ Entrances use the CSS `.rise` helper, not `<Stagger>`. The JS
 * primitive renders `opacity: 0` into the server HTML, so the list stayed
 * invisible until a bundle had downloaded and hydrated — on the mid-range
 * Android this product targets that is seconds of blank screen. Design-system
 * v2 §5: motion must never gate content; prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_STEP_MS = 60

/** Beyond this the stagger's last tile arrives late enough to read as a fault. */
const STAGGER_CAP = 8

/**
 * Grid geometry. 1.6px per minute puts an hour at 96px and a 30-minute haircut
 * at 48px — comfortably clickable with a mouse, which is the only pointer this
 * layout ever sees, while keeping a full salon day inside about one and a half
 * screens of scroll.
 */
const PX_PER_MIN = 1.6
const MIN_BLOCK_PX = 34
const HOUR = 60
/** Never draw a window shorter than this, or a one-booking day looks broken. */
const MIN_WINDOW_MIN = 6 * HOUR

const STATUS_KEY: Record<AppointmentStatus, MessageKey | null> = {
  pending: 'ticket.pending',
  confirmed: null,
  in_progress: 'ticket.inProgress',
  completed: 'ticket.completed',
  cancelled_by_customer: 'ticket.cancelled',
  cancelled_by_salon: 'ticket.cancelled',
  no_show: 'ticket.noShow',
}

/** Struck through and quiet: the row happened, but it no longer holds a chair. */
function isSpent(status: AppointmentStatus): boolean {
  return (
    status === 'cancelled_by_customer' ||
    status === 'cancelled_by_salon' ||
    status === 'no_show'
  )
}

export function DayCalendar({ day }: { day: DayData }) {
  const t = useT()
  const router = useRouter()
  const [open, setOpen] = useState<BoardAppointment | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)

  const previous = addLocalDays(day.localDate, -1)
  const next = addLocalDays(day.localDate, 1)
  const isToday = day.localDate === day.todayLocalDate

  const close = () => {
    setOpen(null)
    setConfirming(false)
  }

  const cancel = async (appointment: BoardAppointment) => {
    // Double-tap guard: the confirm button is disabled on the next render, but
    // two taps inside one frame both see the old props.
    if (pending) return
    setPending(true)
    try {
      const result = await cancelBySalon({
        salonId: day.salonId,
        appointmentId: appointment.id,
      })
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }
      toast.success(t('ticket.cancelled'))
      close()
      router.refresh()
    } catch {
      // The request never reached the server — say so and change nothing.
      toast.error(t('owner.actionFailed'))
    } finally {
      setPending(false)
    }
  }

  const openAppointment = (appointment: BoardAppointment) => {
    setConfirming(false)
    setOpen(appointment)
  }

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label={t('owner.calendarTitle')}
        className="bento flex items-center justify-between gap-2 p-1.5"
      >
        <Button
          size="lg"
          variant="ghost"
          aria-label={t('owner.prevDay')}
          render={<Link href={`/dashboard/calendar?date=${previous}`} />}
        >
          <ChevronLeft aria-hidden />
        </Button>

        <div className="flex min-w-0 items-center gap-3">
          <span className="t-h2 text-ink tabular min-w-0 truncate">
            {formatDayLabel(day.localDate, day.timezone, OWNER_DIGITS)}
          </span>
          {isToday ? (
            <span className="t-print bg-enamel text-chalk rounded-pill shrink-0 px-3 py-1.5">
              {t('owner.todayChip')}
            </span>
          ) : (
            <Link
              href={`/dashboard/calendar?date=${day.todayLocalDate}`}
              className="t-print text-enamel-ink border-line hover:bg-mirror rounded-pill flex min-h-14 shrink-0 items-center border px-4 transition-colors duration-150"
            >
              {t('owner.todayChip')}
            </Link>
          )}
        </div>

        <Button
          size="lg"
          variant="ghost"
          aria-label={t('owner.nextDay')}
          render={<Link href={`/dashboard/calendar?date=${next}`} />}
        >
          <ChevronRight aria-hidden />
        </Button>
      </nav>

      {day.total === 0 ? (
        <div className="bento">
          <EmptyState title={t('owner.calendarEmpty')} />
        </div>
      ) : (
        <>
          <div className="lg:hidden">
            <ChairRail day={day} onOpen={openAppointment} />
          </div>
          <div className="hidden lg:block">
            <TimeGrid day={day} onOpen={openAppointment} />
          </div>
        </>
      )}

      <Sheet
        open={open !== null}
        onOpenChange={(isOpen: boolean) => (isOpen ? undefined : close())}
      >
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-baseline gap-3">
                  <span className="t-serial text-ink">#{open.serial}</span>
                  <span className="min-w-0 truncate">{open.customerName}</span>
                </SheetTitle>
              </SheetHeader>

              {/* Facts, unlabelled. A booking is a time, a service and a price —
                  putting a caption on each one is chrome, not information. */}
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4">
                <p className="t-num text-ink text-base">
                  {formatClock(new Date(open.startsAt), day.timezone, OWNER_DIGITS)}
                  {' – '}
                  {formatClock(new Date(open.endsAt), day.timezone, OWNER_DIGITS)}
                </p>
                <p className="t-body text-ink">
                  {open.services.join(' + ') ||
                    t(open.kind === 'walkin' ? 'ticket.walkin' : 'ticket.booking')}
                </p>
                <p className="t-num text-ink">{formatMoney(open.totalMinor, OWNER_DIGITS)}</p>
                {open.customerPhone ? (
                  <a
                    href={`tel:${open.customerPhone}`}
                    className="t-num text-enamel-ink flex min-h-14 items-center underline underline-offset-4"
                  >
                    {open.customerPhone}
                  </a>
                ) : null}
                <StatusLine status={open.status} />
                <p className="t-meta text-slate">{t('ticket.payAtShop')}</p>
              </div>

              <SheetFooter className="mx-auto w-full max-w-3xl">
                {CANCELLABLE.includes(open.status) ? (
                  confirming ? (
                    <div className="flex gap-2">
                      <Button
                        size="lg"
                        variant="destructive"
                        disabled={pending}
                        className="flex-1"
                        onClick={() => void cancel(open)}
                      >
                        {t('action.confirm')}
                      </Button>
                      <Button
                        size="lg"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => setConfirming(false)}
                      >
                        {t('ticket.cancelKeep')}
                      </Button>
                    </div>
                  ) : (
                    <Button size="lg" variant="secondary" onClick={() => setConfirming(true)}>
                      {t('owner.cancelAppt')}
                    </Button>
                  )
                ) : null}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

/* ── phone and small tablet: a rail of chair columns ────────────────────── */

/**
 * ⚠ No negative margins. This rail used to be `-mx-4 px-4` so it could bleed to
 * the screen edge, which silently broke the moment the screen gutter grew at
 * `sm` — a four-pixel strip of column poking out past the page on every tablet.
 * A scroller that lives inside its own content box cannot go out of sync with
 * a gutter it does not know about.
 */
function ChairRail({
  day,
  onOpen,
}: {
  day: DayData
  onOpen: (appointment: BoardAppointment) => void
}) {
  const t = useT()

  return (
    <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto pb-2">
      {day.columns.map((column) => (
        <section
          key={column.staffId}
          aria-label={t('owner.chairLabel', { n: column.position, name: column.name })}
          className="flex w-[15rem] shrink-0 snap-start flex-col gap-2"
        >
          <h2 className="t-print text-slate truncate">
            {t('owner.chairLabel', { n: column.position, name: column.name })}
          </h2>

          {column.appointments.length === 0 ? (
            <p className="t-meta text-slate border-line rounded-card border border-dashed px-3 py-4">
              {t('owner.calendarEmpty')}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {column.appointments.map((appt, index) => (
                <li
                  key={appt.id}
                  className="rise"
                  style={
                    {
                      '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                    } as CSSProperties
                  }
                >
                  <RailTile appt={appt} day={day} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

function RailTile({
  appt,
  day,
  onOpen,
}: {
  appt: BoardAppointment
  day: DayData
  onOpen: (appointment: BoardAppointment) => void
}) {
  const t = useT()
  const statusKey = STATUS_KEY[appt.status]
  const live = appt.status === 'in_progress'

  return (
    <Pressable
      type="button"
      onClick={() => onOpen(appt)}
      // `.lift` is deliberately NOT used here: it animates `transform` on hover
      // and `Pressable` writes an inline transform on press, so the two fight.
      className={cn(
        'border-line bg-chalk rounded-card shadow-xs hover:bg-mirror flex min-h-14 w-full flex-col items-start gap-0.5 border px-3 py-2.5 text-left transition-colors duration-150',
        live && 'border-enamel',
        isSpent(appt.status) && 'opacity-60',
      )}
    >
      <span className="t-meta text-slate tabular flex w-full items-baseline gap-2">
        <span className="t-num">
          {formatClock(new Date(appt.startsAt), day.timezone, OWNER_DIGITS)}
        </span>
        <span className="t-num text-ink ml-auto">#{appt.serial}</span>
      </span>
      <span
        className={cn(
          't-body text-ink w-full truncate',
          isSpent(appt.status) && 'line-through',
        )}
      >
        {appt.customerName}
      </span>
      <span className="t-meta text-slate w-full truncate">
        {appt.services.join(' + ') ||
          t(appt.kind === 'walkin' ? 'ticket.walkin' : 'ticket.booking')}
      </span>
      {/* Status is never colour alone — the word is always there. */}
      {statusKey ? (
        <span className={cn('t-print', live ? 'text-enamel-ink' : 'text-slate')}>
          {t(statusKey)}
        </span>
      ) : null}
    </Pressable>
  )
}

/* ── laptop and wall tablet: the time grid ──────────────────────────────── */

type Placed = {
  appt: BoardAppointment
  startMin: number
  endMin: number
  /** Which sub-column of an overlapping cluster this block sits in. */
  lane: number
  /** How many sub-columns that cluster needs. */
  lanes: number
}

/**
 * Lays a chair's day out in lanes.
 *
 * The exclusion constraint stops two LIVE bookings sharing a chair-hour, but a
 * cancelled or no-show row keeps its original window and can sit right on top
 * of the replacement. Stacking them would hide one behind the other, so
 * overlapping runs are split into side-by-side lanes — the same thing every
 * calendar does, and the only way both rows stay clickable.
 */
function placeColumn(column: DayColumn, localDate: string, timezone: string): Placed[] {
  const items = column.appointments
    .map((appt) => ({
      appt,
      startMin: minutesSinceLocalMidnight(new Date(appt.startsAt), localDate, timezone),
      endMin: minutesSinceLocalMidnight(new Date(appt.endsAt), localDate, timezone),
    }))
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)

  const out: Placed[] = []
  let cluster: typeof items = []
  let clusterEnd = Number.NEGATIVE_INFINITY

  function flush() {
    if (cluster.length === 0) return
    const laneEnds: number[] = []
    const assigned = cluster.map((item) => {
      let lane = laneEnds.findIndex((end) => end <= item.startMin)
      if (lane === -1) {
        lane = laneEnds.length
        laneEnds.push(item.endMin)
      } else {
        laneEnds[lane] = item.endMin
      }
      return { ...item, lane }
    })
    for (const item of assigned) out.push({ ...item, lanes: laneEnds.length })
    cluster = []
    clusterEnd = Number.NEGATIVE_INFINITY
  }

  for (const item of items) {
    if (cluster.length > 0 && item.startMin >= clusterEnd) flush()
    cluster.push(item)
    clusterEnd = Math.max(clusterEnd, item.endMin)
  }
  flush()

  return out
}

function TimeGrid({
  day,
  onOpen,
}: {
  day: DayData
  onOpen: (appointment: BoardAppointment) => void
}) {
  const t = useT()

  const placed = day.columns.map((column) => ({
    column,
    blocks: placeColumn(column, day.localDate, day.timezone),
  }))

  const all = placed.flatMap((entry) => entry.blocks)
  const earliest = all.length > 0 ? Math.min(...all.map((b) => b.startMin)) : 9 * HOUR
  const latest = all.length > 0 ? Math.max(...all.map((b) => b.endMin)) : 21 * HOUR

  const windowStart = Math.floor(earliest / HOUR) * HOUR
  const windowEnd = Math.max(
    Math.ceil(latest / HOUR) * HOUR,
    windowStart + MIN_WINDOW_MIN,
  )
  const height = (windowEnd - windowStart) * PX_PER_MIN

  const hours: number[] = []
  for (let m = windowStart; m <= windowEnd; m += HOUR) hours.push(m)

  // The server's clock, never the device's — a shop phone set to the wrong hour
  // would otherwise draw the "now" rule in the middle of tomorrow morning.
  const nowMin =
    day.localDate === day.todayLocalDate
      ? minutesSinceLocalMidnight(new Date(day.now), day.localDate, day.timezone)
      : null
  const showNow = nowMin !== null && nowMin >= windowStart && nowMin <= windowEnd

  const top = (minutes: number) => (minutes - windowStart) * PX_PER_MIN

  /**
   * Hour rules as a repeating gradient rather than one absolutely positioned
   * hairline per hour per chair. Fourteen hours across eight chairs is 112
   * elements that exist only to be a line; the gradient is one paint, it can
   * never drift out of alignment with the blocks above it, and it references a
   * palette token rather than a literal colour (v2 §1).
   */
  const rules = {
    backgroundImage: `repeating-linear-gradient(to bottom, var(--color-line-soft) 0 1px, transparent 1px ${HOUR * PX_PER_MIN}px)`,
  }

  return (
    <div
      role="region"
      aria-label={t('owner.calendarGrid')}
      tabIndex={0}
      // A real scroll box, not the page: that is what lets the chair row stick
      // to the top and the hour gutter stick to the left while the other axis
      // moves. `tabIndex` because a scrollable region has to be reachable from
      // the keyboard.
      //
      // ⚠ NOT `.bento`, even though this is a bento surface. `.bento` is
      // unlayered CSS in globals.css and carries `overflow: hidden`, which beats
      // any Tailwind `overflow-*` utility — the grid rendered clipped, with
      // neither axis scrolling and both sticky headers dead. The four
      // declarations are spelled out instead.
      className="border-line bg-chalk rounded-tile shadow-sm max-h-[calc(100dvh-14rem)] min-h-[24rem] overflow-auto border"
    >
      <div
        className="grid w-full"
        style={{
          gridTemplateColumns: `3.5rem repeat(${placed.length}, minmax(11rem, 1fr))`,
          gridTemplateRows: `auto ${height}px`,
        }}
      >
        {/* the corner: above the gutter, left of the chair names */}
        <div
          className="bg-chalk border-line sticky top-0 left-0 z-40 border-r border-b"
          style={{ gridColumn: 1, gridRow: 1 }}
        >
          <span className="sr-only">{t('owner.calendarTime')}</span>
        </div>

        {placed.map(({ column }, index) => (
          <div
            key={`head-${column.staffId}`}
            className={cn(
              'bg-chalk border-line sticky top-0 z-30 flex flex-col justify-center border-b px-3 py-2',
              // `last:` would key off DOM order, and the last DOM child of this
              // grid is the "now" rule, not the last chair — so the rightmost
              // column kept a border that doubled up with the card's own.
              index < placed.length - 1 && 'border-r',
            )}
            style={{ gridColumn: index + 2, gridRow: 1 }}
          >
            <span className="t-h2 text-ink truncate">{column.name}</span>
            <span className="t-print text-slate truncate">
              {t('ticket.chair', { n: column.position })}
            </span>
          </div>
        ))}

        {/* the hour gutter, pinned to the left edge of the scroll box */}
        <div
          className="bg-chalk border-line sticky left-0 z-20 border-r"
          style={{ gridColumn: 1, gridRow: 2 }}
        >
          <div className="relative h-full">
            {hours.map((minute) => (
              <span
                key={minute}
                className="t-num text-slate absolute right-2 -translate-y-1/2 text-[0.6875rem] whitespace-nowrap"
                style={{ top: top(minute) }}
              >
                {formatWallClock(minutesToTime(minute), OWNER_DIGITS)}
              </span>
            ))}
          </div>
        </div>

        {placed.map(({ column, blocks }, index) => (
          <div
            key={`col-${column.staffId}`}
            className={cn('border-line relative', index < placed.length - 1 && 'border-r')}
            style={{ gridColumn: index + 2, gridRow: 2, ...rules }}
          >
            {blocks.map((block) => (
              <GridBlock
                key={block.appt.id}
                block={block}
                day={day}
                top={top(block.startMin)}
                onOpen={onOpen}
              />
            ))}
          </div>
        ))}

        {/* now, drawn over the blocks so it is never buried under one */}
        {showNow ? (
          <div
            aria-hidden="true"
            className="pointer-events-none relative z-10"
            style={{ gridColumn: '1 / -1', gridRow: 2 }}
          >
            <span
              className="bg-enamel absolute right-0 left-14 block h-px"
              style={{ top: top(nowMin) }}
            />
            <span
              className="t-print bg-enamel text-chalk rounded-pill absolute left-14 -translate-y-1/2 px-1.5 py-0.5"
              style={{ top: top(nowMin) }}
            >
              {t('owner.calendarNow')}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function GridBlock({
  block,
  day,
  top,
  onOpen,
}: {
  block: Placed
  day: DayData
  top: number
  onOpen: (appointment: BoardAppointment) => void
}) {
  const t = useT()
  const { appt, lane, lanes } = block
  const statusKey = STATUS_KEY[appt.status]
  const live = appt.status === 'in_progress'
  const spent = isSpent(appt.status)

  const clock = formatClock(new Date(appt.startsAt), day.timezone, OWNER_DIGITS)
  const height = Math.max((block.endMin - block.startMin) * PX_PER_MIN, MIN_BLOCK_PX)

  return (
    <button
      type="button"
      onClick={() => onOpen(appt)}
      aria-label={t('owner.calendarOpen', { name: appt.customerName, time: clock })}
      style={{
        top,
        height,
        left: `${(lane / lanes) * 100}%`,
        width: `${100 / lanes}%`,
      }}
      className={cn(
        'group/block absolute overflow-hidden p-1 text-left',
        'focus-visible:outline-enamel focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px]',
      )}
    >
      <span
        className={cn(
          'border-line bg-chalk rounded-ticket shadow-xs flex h-full flex-col gap-0.5 overflow-hidden border border-l-4 px-2 py-1 transition-colors duration-150',
          // Status carries fill + text + shape, never colour alone (v2 §0.3).
          live
            ? 'border-l-enamel bg-enamel-soft'
            : appt.status === 'pending'
              ? 'border-l-amber bg-amber-soft'
              : spent
                ? 'border-l-slate-soft bg-mirror opacity-70'
                : 'border-l-enamel-lift group-hover/block:bg-mirror',
        )}
      >
        <span className="t-num text-slate flex items-baseline gap-1.5 text-[0.6875rem] whitespace-nowrap">
          <span>{clock}</span>
          <span className="text-ink ml-auto">#{appt.serial}</span>
        </span>
        <span
          className={cn(
            't-body text-ink truncate text-[0.8125rem] leading-tight',
            spent && 'line-through',
          )}
        >
          {appt.customerName}
        </span>
        <span className="t-meta text-slate truncate text-[0.75rem]">
          {appt.services.join(' + ') ||
            t(appt.kind === 'walkin' ? 'ticket.walkin' : 'ticket.booking')}
        </span>
        {statusKey ? (
          <span className={cn('t-print truncate', live ? 'text-enamel-ink' : 'text-slate')}>
            {t(statusKey)}
          </span>
        ) : null}
      </span>
    </button>
  )
}

/** Status is never colour alone (design-system §2) — this is the text half. */
function StatusLine({ status }: { status: AppointmentStatus }) {
  const t = useT()
  const key = STATUS_KEY[status]
  if (!key) return null
  return <p className="t-print text-slate">{t(key)}</p>
}

export default DayCalendar
