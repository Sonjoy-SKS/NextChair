'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { MapPin, Phone } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { HoursTable, type HoursRow } from '@/components/salon/HoursTable'
import { ReviewList, type ReviewItem } from '@/components/salon/ReviewList'
import { useT } from '@/lib/i18n/client'

/**
 * Contact · hours · map · reviews (design-system §5.2).
 *
 * ⚠ NO MAP ON FIRST PAINT (§8). Leaflet touches `window` on import, weighs more
 * than the rest of this route put together, and answers "where" when the
 * question is "how soon". So it is `dynamic(..., { ssr: false })` AND gated
 * behind `openedMap` — the import does not even start until the tab is tapped.
 * Its stylesheet lives in `SalonMiniMap` rather than here, so that goes with it
 * instead of shipping on every salon page.
 */

const LazyMap = dynamic(() => import('@/components/salon/SalonMiniMap'), {
  ssr: false,
  // A skeleton, never a spinner (§8).
  loading: () => <div aria-hidden className="shimmer rounded-card h-56 w-full" />,
})

export type SalonTabsProps = {
  about: string | null
  phone: string | null
  addressLine: string | null
  area: string | null
  city: string | null
  lat: number | null
  lng: number | null
  name: string
  timezone: string
  hours: HoursRow[]
  todayWeekday: number
  reviews: ReviewItem[]
  acceptsWalkins: boolean
}

export function SalonTabs({
  about,
  phone,
  addressLine,
  area,
  city,
  lat,
  lng,
  name,
  timezone,
  hours,
  todayWeekday,
  reviews,
  acceptsWalkins,
}: SalonTabsProps) {
  const t = useT()
  const [openedMap, setOpenedMap] = useState(false)

  const hasPin = lat !== null && lng !== null
  const directions = hasPin
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        [name, area, city].filter(Boolean).join(' '),
      )}`

  return (
    <Tabs
      defaultValue="contact"
      onValueChange={(value) => {
        if (value === 'map') setOpenedMap(true)
      }}
    >
      <h2 className="t-print text-slate">{t('salon.detailsHead')}</h2>

      {/* A segmented control on a recessed well, rather than an underline: it
          reads as a switch you can press, which is what it is. */}
      <TabsList className="no-scrollbar w-full overflow-x-auto shadow-[var(--shadow-inset)] lg:w-fit lg:overflow-visible">
        <TabsTrigger value="contact">{t('salon.contact')}</TabsTrigger>
        <TabsTrigger value="hours">{t('salon.hours')}</TabsTrigger>
        <TabsTrigger value="map">{t('salon.map')}</TabsTrigger>
        <TabsTrigger value="reviews">{t('salon.reviews')}</TabsTrigger>
      </TabsList>

      {/* ── contact ───────────────────────────────────────────────────────── */}
      <TabsContent value="contact" className="bento flex flex-col gap-3 p-4">
        {about ? (
          <div className="flex flex-col gap-1">
            <h3 className="t-print text-slate">{t('salon.about')}</h3>
            <p className="t-body text-ink">{about}</p>
          </div>
        ) : null}

        {addressLine || area || city ? (
          <p className="t-body text-slate flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{[addressLine, area, city].filter(Boolean).join(', ')}</span>
          </p>
        ) : null}

        <p className="t-meta text-slate">
          {acceptsWalkins ? t('salon.acceptsWalkins') : t('salon.noWalkins')}
        </p>

        <div className="flex flex-wrap gap-2">
          {phone ? (
            <Button
              variant="secondary"
              render={
                <a href={`tel:${phone}`}>
                  <Phone aria-hidden />
                  {t('salon.callToBook')}
                </a>
              }
            />
          ) : null}
          <Button
            variant="secondary"
            render={
              <a href={directions} target="_blank" rel="noreferrer noopener">
                <MapPin aria-hidden />
                {t('salon.directions')}
              </a>
            }
          />
        </div>
      </TabsContent>

      {/* ── hours ─────────────────────────────────────────────────────────── */}
      <TabsContent value="hours" className="bento p-4">
        <HoursTable hours={hours} todayWeekday={todayWeekday} />
      </TabsContent>

      {/* ── map: nothing is imported until this tab has been opened ───────── */}
      <TabsContent value="map" className="bento p-3">
        {hasPin && openedMap ? (
          <LazyMap lat={lat} lng={lng} name={name} />
        ) : (
          <div
            aria-hidden={hasPin ? 'true' : undefined}
            className="bg-mirror-deep rounded-card text-slate t-meta flex h-56 w-full items-center justify-center px-4 text-center"
          >
            {/* A salon with no pin used to print "Get directions" here, which
                is a button's label, not an explanation. */}
            {hasPin ? t('home.mapLoading') : t('cust.noMap')}
          </div>
        )}
      </TabsContent>

      {/* ── reviews ───────────────────────────────────────────────────────── */}
      <TabsContent value="reviews" className="bento p-4">
        <ReviewList reviews={reviews} timezone={timezone} />
      </TabsContent>
    </Tabs>
  )
}

export default SalonTabs
