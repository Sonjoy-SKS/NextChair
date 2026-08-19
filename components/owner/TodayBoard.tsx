'use client'

import Link from 'next/link'
import { CloudOff, History } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type CSSProperties,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AddWalkInSheet } from '@/components/owner/AddWalkInSheet'
import { ChairCard } from '@/components/owner/ChairCard'
import { DayTotals } from '@/components/owner/DayTotals'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import {
  BOARD_SECONDARY,
  OwnerScreen,
  OwnerScreenHeader,
} from '@/components/owner/OwnerScreenHeader'
import { PendingRequests } from '@/components/owner/PendingRequests'
import { WaitingList } from '@/components/owner/WaitingList'
import { Button } from '@/components/ui/button'
import {
  acceptBooking,
  completeService,
  markNoShow,
  rejectBooking,
  startService,
} from '@/lib/actions/queue'
import { POLL_OWNER_MS } from '@/lib/constants'
import { useT } from '@/lib/i18n/client'
import type { BoardAppointment, BoardData } from '@/lib/owner/board'
import type { ActionResult } from '@/lib/utils/errors'
import { formatAgo } from '@/lib/utils/time'

/**
 * The owner's today board (design-system §5.5). This screen is the product.
 *
 * Three things it has to get right, in order:
 *
 *  1. TWO ACTIONS PER CHAIR. Never three. See ChairCard.
 *  2. OPTIMISTIC WITH ROLLBACK. Tapping Done marks it done on the spot. If the
 *     phone drops signal mid-tap the card comes back and a toast says so — a
 *     phantom completion is worse than a slow one, because the customer's
 *     number would drop for a haircut that never finished.
 *  3. NO SPINNER ON REFRESH. The 10 s poll updates numbers in place with
 *     tabular figures, so nothing on the board jumps while it is being read
 *     from across the room.
 *
 * DESKTOP. Above `xl` the queue moves into its own rail beside the chairs
 * instead of sitting below them: on a wall tablet the waiting list was under the
 * fold on the one screen nobody scrolls, because the person reading it is three
 * metres away holding scissors. The chairs themselves use `auto-fill` with a
 * 20rem floor rather than a fixed column count — a chair card narrower than that
 * squeezes the two 64px buttons until DONE and No-show stop being readable, and
 * dropping to fewer columns is always the right trade.
 *
 * v2 surfaces this on `--gradient-ink` with a `.glass-dark` header instead of
 * the flat `ink` fill it used to have — §5.5's "this screen is a BOARD" was
 * being contradicted by a white header band sitting across the top of it. The
 * gradient is also what earns the glass: a glass panel over a flat colour looks
 * like a mistake (v2 §2).
 */

/** What the owner just did to a row, before the server has agreed. */
type Override = 'started' | 'completed' | 'noShow' | 'accepted' | 'rejected'

type ActionCall = (input: {
  salonId: string
  appointmentId: string
}) => Promise<ActionResult<{ serial: number }>>

const STALE_AFTER_MS = 3 * POLL_OWNER_MS

/**
 * Past this many chairs the stagger's last card arrives late enough to read as
 * a fault, so every card beyond it shares the last delay (v2 §5).
 *
 * ⚠ The entrance is the CSS `.rise` helper, NOT `<Stagger>`. The JS primitive
 * renders `opacity: 0` into the server HTML, and this screen is server-rendered
 * with real data specifically so the owner never opens it to nothing — shipping
 * an invisible board that only appears once a bundle has downloaded and
 * hydrated on a mid-range Android undoes exactly that. Design-system v2 §5 is
 * explicit: motion must never gate content, prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_CAP = 8
const STAGGER_STEP_MS = 60

/**
 * Tab visibility as an external store. The poll pauses when the owner puts the
 * phone in their pocket — a board polling every 10 s all afternoon on mobile
 * data is a bill, not a feature.
 */
function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const getVisibility = () => document.visibilityState === 'visible'
const getServerVisibility = () => true

export function TodayBoard({ initial }: { initial: BoardData }) {
  const t = useT()
  const [overrides, setOverrides] = useState<Record<string, Override>>({})
  const [, startAction] = useTransition()
  const [nowTick, setNowTick] = useState(() => Date.now())
  const visible = useSyncExternalStore(
    subscribeVisibility,
    getVisibility,
    getServerVisibility,
  )

  /**
   * ⚠ The board's own clock, not the server's, and captured once.
   *
   * Staleness used to be `Date.now() - Date.parse(board.now)` — a client clock
   * minus a SERVER clock. A shop phone running four minutes fast opened the
   * board to "Updated 4m ago" and a warning bar over live data, which is the
   * exact opposite of what that bar is for. Every later `dataUpdatedAt` comes
   * from the same device clock, so measuring against a device-clock baseline is
   * the only comparison that is apples to apples.
   */
  const [mountedAt] = useState(() => Date.now())

  const query = useQuery<BoardData>({
    queryKey: ['owner-board', initial.salonId],
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/api/owner/board?salonId=${encodeURIComponent(initial.salonId)}`,
        { signal, cache: 'no-store' },
      )
      if (!response.ok) throw new Error(`board ${response.status}`)
      return (await response.json()) as BoardData
    },
    initialData: initial,
    initialDataUpdatedAt: mountedAt,
    // Paused when the tab is hidden: an owner's phone in a pocket must not
    // poll every 10 s all afternoon.
    refetchInterval: visible ? POLL_OWNER_MS : false,
    refetchIntervalInBackground: false,
  })

  // Stable across renders in TanStack Query v5, so this subscribes once.
  const refetch = query.refetch

  /**
   * Coming back to the board must not show a number from ten minutes ago for up
   * to ten more seconds — ask again the moment the tab is looked at.
   *
   * ⚠ The hidden → visible EDGE only, never the mount.
   *
   * `staleTime` is 0 for every query in this app (a cached wait time is a wrong
   * wait time), so `initialData` is already stale when the board hydrates and
   * TanStack refetches on mount by itself. Firing a second refetch from here
   * raced that one: two requests for the same key, the first cancelled
   * in flight. Every single board load showed a failed `/api/owner/board`
   * request in the browser and cost the salon a duplicate DB read.
   *
   * Seeding the ref with the first value is what makes mounting not count as a
   * resume — the same trick, for the same reason, as `useVisibilityPolling`.
   */
  const wasVisible = useRef(visible)
  useEffect(() => {
    if (visible && !wasVisible.current) void refetch()
    wasVisible.current = visible
  }, [visible, refetch])

  // Keeps the "last updated" line honest while the connection is down, which is
  // the only time the poll is not already re-rendering this component.
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])

  /** Ids with a write in flight. Written synchronously; see `run`. */
  const inFlight = useRef<Set<string>>(new Set())

  const clearOverride = useCallback((id: string) => {
    inFlight.current.delete(id)
    setOverrides((current) => {
      if (!(id in current)) return current
      const next = { ...current }
      delete next[id]
      return next
    })
  }, [])

  const run = useCallback(
    (appointment: BoardAppointment, override: Override, call: ActionCall) => {
      // ⚠ The guard against a double tap, and it is a ref rather than the
      // `overrides` state on purpose. `busy` disables the buttons on the NEXT
      // render; two taps inside one frame both see the old props and both fire.
      // Two Done calls on one appointment is an illegal transition, which the
      // owner reads as "that did not go through" while it very much did. A ref
      // is written synchronously, so the second tap sees the first one.
      if (inFlight.current.has(appointment.id)) return
      inFlight.current.add(appointment.id)
      setOverrides((current) => ({ ...current, [appointment.id]: override }))

      startAction(async () => {
        try {
          const result = await call({
            salonId: initial.salonId,
            appointmentId: appointment.id,
          })

          if (!result.ok) {
            clearOverride(appointment.id)
            // The action already knows what went wrong and in which language.
            toast.error(t(result.message))
            void refetch()
            return
          }

          // Only drop the optimistic layer once the server's own version of the
          // board has landed, or the card would flicker back for one frame.
          await refetch()
          clearOverride(appointment.id)
        } catch {
          // Thrown, not returned: the request never reached the server. Roll
          // back — no phantom completion.
          clearOverride(appointment.id)
          toast.error(t('owner.actionFailed'))
        }
      })
    },
    [clearOverride, initial.salonId, refetch, t],
  )

  const board = applyOverrides(query.data, overrides)
  const busyIds = new Set(Object.keys(overrides))
  const offline = query.isError
  const staleMs = nowTick - query.dataUpdatedAt
  const stale = !offline && staleMs > STALE_AFTER_MS

  return (
    <div
      className="text-chalk flex flex-1 flex-col"
      // A composite gradient, not a scale step — so it is a CSS variable rather
      // than a `bg-*` utility (v2 §1).
      style={{ background: 'var(--gradient-ink)' }}
    >
      <OwnerScreenHeader
        title={board.salonName}
        tone="dark"
        width="board"
        right={
          <OpenSwitch salonId={board.salonId} isOpenNow={board.isOpenNow} tone="dark" />
        }
      >
        <DayTotals
          localDate={board.localDate}
          timezone={board.timezone}
          totals={board.totals}
        />
      </OwnerScreenHeader>

      <OwnerScreen width="board" className="flex flex-1 flex-col gap-5">
        {offline || stale ? (
          <div
            role="status"
            className="glass-dark rounded-tile flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <p className="t-meta text-mirror flex items-center gap-2">
              {offline ? (
                <CloudOff aria-hidden className="text-signal size-4 shrink-0" />
              ) : (
                <History aria-hidden className="text-amber size-4 shrink-0" />
              )}
              <span>
                {offline
                  ? t('err.network')
                  : t('home.updated', {
                      n: formatAgo(new Date(query.dataUpdatedAt), new Date(nowTick)),
                    })}
              </span>
            </p>
            <Button
              size="lg"
              variant="secondary"
              className={BOARD_SECONDARY}
              onClick={() => void refetch()}
            >
              {offline ? t('action.retry') : t('owner.refresh')}
            </Button>
          </div>
        ) : null}

        {!board.isOpenNow ? (
          <div className="glass-dark border-signal! rounded-tile flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <p className="t-body text-chalk max-w-[38ch]">{t('owner.closedBoard')}</p>
            <OpenSwitch salonId={board.salonId} isOpenNow={board.isOpenNow} tone="dark" />
          </div>
        ) : !board.live.isOpen ? (
          <div className="glass-dark rounded-tile flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <p className="t-body text-chalk">{t('owner.outsideHours')}</p>
            <Link
              href="/dashboard/hours"
              className="t-meta text-enamel-lift flex min-h-14 items-center underline underline-offset-4"
            >
              {t('owner.hours')}
            </Link>
          </div>
        ) : null}

        {/* Chairs left, queue right. Below `xl` the rail folds back under the
            chairs, which is the phone layout unchanged. */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            {!board.autoConfirm ? (
              <PendingRequests
                appointments={board.pending}
                timezone={board.timezone}
                busyIds={busyIds}
                onAccept={(appt) => run(appt, 'accepted', acceptBooking)}
                onReject={(appt) => run(appt, 'rejected', rejectBooking)}
              />
            ) : null}

            {board.chairs.length === 0 ? (
              <div className="glass-dark rounded-tile flex flex-col items-start gap-3 px-4 py-8">
                <p className="t-h2 text-chalk">{t('owner.noChairs')}</p>
                <Button
                  size="lg"
                  variant="secondary"
                  className={BOARD_SECONDARY}
                  render={<Link href="/dashboard/staff" />}
                >
                  {t('owner.noChairsAction')}
                </Button>
              </div>
            ) : (
              <section className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-5">
                {board.chairs.map((chair, index) => {
                  const card = (
                    <ChairCard
                      chair={chair}
                      timezone={board.timezone}
                      nowMs={Date.parse(board.now)}
                      busy={
                        (chair.current !== null && busyIds.has(chair.current.id)) ||
                        (chair.next !== null && busyIds.has(chair.next.id))
                      }
                      onStart={(appt) => run(appt, 'started', startService)}
                      onDone={(appt) => run(appt, 'completed', completeService)}
                      onNoShow={(appt) => run(appt, 'noShow', markNoShow)}
                    />
                  )

                  return (
                    <div
                      key={chair.staffId}
                      className="rise min-w-0"
                      style={
                        {
                          '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                        } as CSSProperties
                      }
                    >
                      {card}
                    </div>
                  )
                })}
              </section>
            )}
          </div>

          {/* The rail scrolls itself rather than growing past the viewport, or a
              twenty-deep queue would drag the sticky column off the bottom. The
              scrollbar is deliberately left visible — a hidden one on a region
              that scrolls is a feature nobody finds. */}
          <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto">
            <WaitingList appointments={board.waiting} timezone={board.timezone} />
            <AddWalkInSheet
              salonId={board.salonId}
              services={board.services}
              acceptsWalkins={board.acceptsWalkins}
              onAdded={() => void refetch()}
            />
          </aside>
        </div>
      </OwnerScreen>
    </div>
  )
}

/**
 * The optimistic layer. It is deliberately shallow: it removes the row the
 * owner just acted on and moves a started row into its chair, and it does NOT
 * try to guess who the queue promotes next. Guessing that wrong is worse than
 * waiting the ~300 ms for the server's answer, because the wrong guess is a
 * name on a chair.
 */
function applyOverrides(board: BoardData, overrides: Record<string, Override>): BoardData {
  const ids = Object.keys(overrides)
  if (ids.length === 0) return board

  let done = board.totals.done
  let moneyMinor = board.totals.moneyMinor

  const chairs = board.chairs.map((chair) => {
    let current = chair.current
    let next = chair.next

    if (current && overrides[current.id]) {
      if (overrides[current.id] === 'completed') {
        done += 1
        moneyMinor += current.totalMinor
      }
      current = null
    }

    if (next && overrides[next.id] === 'started') {
      current = { ...next, status: 'in_progress', startedAt: board.now }
      next = null
    } else if (next && overrides[next.id]) {
      next = null
    }

    return { ...chair, current, next, idleMin: current ? null : chair.idleMin }
  })

  return {
    ...board,
    chairs,
    waiting: board.waiting.filter((a) => !overrides[a.id]),
    pending: board.pending.filter((a) => !overrides[a.id]),
    totals: { done, moneyMinor },
  }
}

export default TodayBoard
