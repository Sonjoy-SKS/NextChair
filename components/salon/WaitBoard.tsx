'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { MapPin, RefreshCw, WifiOff } from 'lucide-react'
import { ClosedGroup } from './ClosedGroup'
import { LocationGate } from './LocationGate'
import { RadiusPicker, canWiden, radiusKm, widerRadius } from './RadiusPicker'
import { SalonStubRow } from './SalonStubRow'
import { SortChips, type BoardView } from './SortChips'
import { BoardSkeleton } from './BoardSkeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Stagger, StaggerItem } from '@/components/motion'
import { Button } from '@/components/ui/button'
import { DEFAULT_RADIUS_M } from '@/lib/availability/constants'
import type { NearbySalon, NearbySort } from '@/lib/availability/types'
import { useGeolocation } from '@/lib/hooks/useGeolocation'
import { useNearby } from '@/lib/hooks/useNearby'
import { useDefaultRadius } from '@/lib/hooks/useSearchPrefs'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * The wait board — the screen the whole product is judged on (§5.1).
 *
 * A ranked list with one enormous number per row. Not a map, not a directory:
 * the customer is asking "where can I sit soonest, and how long until I walk
 * out", and every decision here serves that question.
 *
 * SHAPE BY BREAKPOINT
 *
 *   phone   one column of compact rows, filters on a scrolling chip rail.
 *   md      a two-column card grid; each salon gets its cover as a banner.
 *   lg      the filters stop scrolling and settle into a persistent toolbar
 *           tile, because on a pointer device a rail you have to drag is a rail
 *           you never touch.
 *   xl      three columns.
 *
 * The map is still a TOGGLE and still tap-gated. From `lg` it opens as the
 * right half of a two-pane view with the ranked list beside it, which is the
 * one arrangement where a map earns its space: you can read the wait numbers
 * and see where they are at the same time. Leaflet is behind
 * `dynamic(..., { ssr: false })` and is only ever fetched when the Map chip is
 * pressed, which is what keeps /home's first-load JS inside the 200 KB budget
 * (§8).
 */

const SalonMap = dynamic(() => import('@/components/map/SalonMap'), {
  ssr: false,
  loading: () => <MapLoading />,
})

function MapLoading() {
  const { t } = useLocale()
  return (
    <div className="bento flex h-[65vh] min-h-80 items-center justify-center lg:h-[calc(100dvh-9rem)]">
      <span className="t-meta text-slate">{t('home.mapLoading')}</span>
    </div>
  )
}

/** Beyond this the last row's entrance feels broken rather than dealt (v2 §5). */
const STAGGER_CAP = 8

export type WaitBoardProps = {
  initialSort?: NearbySort
  initialRadiusM?: number
  className?: string
}

export function WaitBoard({
  initialSort = 'soonest',
  initialRadiusM = DEFAULT_RADIUS_M,
  className,
}: WaitBoardProps) {
  const { t, n } = useLocale()
  const router = useRouter()

  const geo = useGeolocation()
  const [sort, setSort] = useState<NearbySort>(initialSort)
  const [view, setView] = useState<BoardView>('list')
  // Remembered per device, so a customer who always widens to 10 km stops
  // having to. `initialRadiusM` is the fallback when nothing is stored yet, and
  // the same value is editable as a row on /profile.
  const { radiusM, setRadiusM } = useDefaultRadius(initialRadiusM)

  const nearby = useNearby({
    lat: geo.choice?.lat ?? null,
    lng: geo.choice?.lng ?? null,
    radiusM,
    sort,
    enabled: geo.phase !== 'hydrating',
  })

  // The engine already sorts closed salons last; splitting here is what keeps
  // them out of the ranked list entirely rather than at the end of it.
  const { openSalons, closedSalons } = useMemo(() => {
    const openSalons: NearbySalon[] = []
    const closedSalons: NearbySalon[] = []
    for (const salon of nearby.salons) {
      if (salon.live.isOpen) openSalons.push(salon)
      else closedSalons.push(salon)
    }
    return { openSalons, closedSalons }
  }, [nearby.salons])

  const gate = (
    <LocationGate
      phase={geo.phase}
      error={geo.error}
      canDismiss={geo.choice !== null}
      onUseDevice={geo.requestDevice}
      onPickArea={geo.chooseArea}
      onDismiss={geo.dismiss}
    />
  )

  /* ── nothing decided yet: skeletons, never a blank screen ─────────────── */
  if (geo.phase === 'hydrating') {
    return (
      <div className={cn('flex flex-col gap-3 pt-3 lg:gap-5 lg:pt-5', className)}>
        <BoardSkeleton rows={6} layout="card" />
      </div>
    )
  }

  /* ── first use: explain before the browser prompt ─────────────────────── */
  if (geo.choice === null) {
    return (
      <div className={cn('flex flex-col gap-3 pt-3 lg:gap-5 lg:pt-5', className)}>
        <div className="lg:mx-auto lg:w-full lg:max-w-xl">{gate}</div>
      </div>
    )
  }

  // "Nothing you can walk into" is the fact worth stating, so a list of only
  // closed salons still counts as empty — the collapsed group stays below it.
  const showEmpty = nearby.hasData && openSalons.length === 0
  const onMap = view === 'map'

  /* ── the ranked list, shared by the single-pane and two-pane arrangements ── */
  const rankedList = (
    <>
      {openSalons.length > 0 ? (
        <p className="text-slate flex items-baseline gap-2 pb-2">
          <span
            aria-hidden
            className="bg-enamel block size-1.5 shrink-0 -translate-y-0.5 rounded-pill"
          />
          <span className="t-print">{t('home.openHead')}</span>
          <span className="t-meta t-num text-ink" data-live>
            {n(openSalons.length)}
          </span>
        </p>
      ) : null}

      <Stagger
        as="ul"
        className={cn(
          // ⚠ `grid-cols-1` is load-bearing, not decoration. A bare `grid` gets
          // ONE IMPLICIT `auto` column, whose base size is the row's
          // min-content — and `SalonStubRow`'s name is `truncate`, i.e.
          // `white-space: nowrap`, so its min-content is the whole untruncated
          // name. A salon called "Bondhu Hair Cutting And Gents Grooming Point"
          // therefore pushed the single column to 411px inside a 336px lane:
          // the name never ellipsised, every card on the board grew to match,
          // and the whole page scrolled sideways at 360px. `grid-cols-1` is
          // `minmax(0, 1fr)` — a definite track with a zero floor — which is
          // what lets `truncate` do its job.
          'grid grid-cols-1 gap-3 empty:hidden',
          // In the two-pane view the list is the narrow half, so it stays one
          // column however wide the window gets.
          !onMap && 'md:grid-cols-2 xl:grid-cols-3',
        )}
      >
        {openSalons.map((salon, index) =>
          // Past the cap the entrance is dropped rather than delayed: a row
          // that lands three seconds late reads as a bug.
          index < STAGGER_CAP ? (
            <StaggerItem as="li" key={salon.id} className="h-full">
              <SalonStubRow salon={salon} layout={onMap ? 'row' : 'card'} />
            </StaggerItem>
          ) : (
            <li key={salon.id} className="h-full">
              <SalonStubRow salon={salon} layout={onMap ? 'row' : 'card'} />
            </li>
          ),
        )}
      </Stagger>
    </>
  )

  return (
    <div className={cn('flex flex-col gap-3 pt-3 lg:gap-5 lg:pt-5', className)}>
      {/* ── the toolbar. A scrolling chip rail on a phone; a settled tile from
             `lg`, where a rail you have to drag is a rail nobody touches. ──── */}
      <div
        role="group"
        aria-label={t('cust.filters')}
        className="flex flex-col gap-2 lg:rounded-tile lg:border-line lg:bg-chalk lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-4 lg:gap-y-2 lg:border lg:px-4 lg:py-3 lg:shadow-[var(--shadow-sm)]"
      >
        {/* Near Bashundhara · 3 km  [change] — an area name, never coordinates. */}
        <div className="flex min-h-11 flex-wrap items-center gap-2 lg:flex-nowrap">
          <span className="text-slate flex min-w-0 items-center gap-1.5">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="t-meta min-w-0 truncate">
              {geo.choice.areaName
                ? t('home.near', { area: geo.choice.areaName })
                : t('home.nearYou')}
            </span>
          </span>

          <RadiusPicker radiusM={radiusM} onChange={setRadiusM} className="shrink-0" />

          <span className="flex-1 lg:hidden" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 px-3"
            onClick={geo.reopen}
          >
            {t('action.change')}
          </Button>
        </div>

        <span aria-hidden="true" className="bg-line hidden w-px self-stretch lg:block" />

        <SortChips
          sort={sort}
          onSortChange={setSort}
          view={view}
          onViewChange={setView}
          className="lg:min-w-0 lg:flex-1"
        />
      </div>

      {/* Offline WITH a list: keep it, say so, do not blank the screen. Offline
          with nothing loaded is handled below, where the retry lives. */}
      {!nearby.isOnline && nearby.hasData ? (
        <p className="bento t-meta text-slate flex items-center gap-2 px-4 py-3">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          {t('home.offline')}
        </p>
      ) : null}

      {geo.isAsking ? <div className="lg:max-w-xl">{gate}</div> : null}

      {/* A refresh that failed while a list is on screen is a note, not a
          takeover — the numbers we already have are still the best we have. */}
      {nearby.isError && nearby.hasData ? (
        <p className="bento t-meta text-slate flex flex-wrap items-center gap-2 px-4 py-3">
          <span className="min-w-0 flex-1">{t('home.error')}</span>
          <button
            type="button"
            onClick={nearby.refetch}
            className="text-enamel-ink inline-flex min-h-11 items-center gap-1.5 underline underline-offset-2"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t('action.retry')}
          </button>
        </p>
      ) : null}

      {/* Nothing has ever loaded. Skeletons only while a request is actually
          possible — offline, they would be a promise we cannot keep. */}
      {!nearby.hasData && !nearby.isOnline ? (
        <ErrorState
          icon={<WifiOff className="size-5" aria-hidden="true" />}
          title={t('home.offline')}
          onRetry={nearby.refetch}
        />
      ) : !nearby.hasData && nearby.isError ? (
        <ErrorState title={t('home.error')} onRetry={nearby.refetch} />
      ) : !nearby.hasData && nearby.isPending ? (
        <BoardSkeleton rows={6} layout={onMap ? 'row' : 'card'} />
      ) : null}

      {showEmpty ? (
        <EmptyState
          icon={<MapPin className="size-5" aria-hidden="true" />}
          title={t('home.empty', { n: n(radiusKm(radiusM)) })}
          action={
            canWiden(radiusM) ? (
              <Button type="button" onClick={() => setRadiusM(widerRadius(radiusM))}>
                {t('home.emptyAction')}
              </Button>
            ) : (
              <Button type="button" onClick={geo.reopen}>
                {t('loc.pickArea')}
              </Button>
            )
          }
        />
      ) : null}

      {/* ── the ONE live region on this screen ────────────────────────────────
          It holds a SUMMARY and nothing else. It used to wrap the whole list,
          which meant a 20 s poll that nudged one salon's wait re-read every
          row on the board to a screen-reader user — dozens of lines of speech
          for one changed number. A short count is the fact that is actually
          worth interrupting for; the rows below are navigable at leisure.
          Always mounted, because a live region that arrives with its own
          content has nothing to compare against and announces nothing. */}
      <p aria-live="polite" className="sr-only">
        {openSalons.length === 1
          ? t('cust.openSummaryOne')
          : t('cust.openSummary', { n: n(openSalons.length) })}
      </p>

      {onMap ? (
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          {/* On a phone the map REPLACES the list — two panes on 360px is two
              unusable panes. From `lg` they sit side by side. */}
          <div className="hidden lg:block lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:pr-1">
            {rankedList}
          </div>

          <div role="region" aria-label={t('cust.mapPane')} className="lg:sticky lg:top-6">
            <SalonMap
              salons={nearby.salons}
              center={{ lat: geo.choice.lat, lng: geo.choice.lng }}
              onSelect={(salon) => router.push(`/salon/${salon.slug}`)}
              className="lg:h-[calc(100dvh-9rem)]"
            />
          </div>
        </div>
      ) : (
        <>
          {rankedList}
          <ClosedGroup salons={closedSalons} />
        </>
      )}
    </div>
  )
}

export default WaitBoard
