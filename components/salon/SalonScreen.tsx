'use client'

import { useState, type ReactNode } from 'react'
import { SalonBookingPanel } from './SalonBookingPanel'
import { ServicePicker, type ServiceOption } from './ServicePicker'
import type { LiveStatus } from '@/lib/availability/types'
import { useT } from '@/lib/i18n/client'

/**
 * The salon page's shape, and the one piece of state both halves of it share.
 *
 *   phone   one stacked column — cover, menu, details — with the running total
 *           floating above the tab bar. Unchanged.
 *   lg      two columns. Everything you read is on the left; everything you are
 *           deciding is pinned on the right.
 *
 * The cover, the details tabs and the reviews arrive as `ReactNode` props
 * rendered on the SERVER, so nothing about this client boundary makes the
 * salon's own content wait for JS. Only the service selection — the one thing
 * that genuinely has to be interactive — lives here, and it is handed to both
 * the picker and the panel so the total on the right is the same total the
 * checkboxes on the left just changed.
 */

export type SalonScreenProps = {
  salonId: string
  services: ServiceOption[]
  initialLive: LiveStatus
  /** `/salon/[slug]/book`. */
  bookHref: string
  /** `<SalonHeader>`, rendered by the server. */
  header: ReactNode
  /** `<SalonTabs>`, rendered by the server. */
  details: ReactNode
}

export function SalonScreen({
  salonId,
  services,
  initialLive,
  bookHref,
  header,
  details,
}: SalonScreenProps) {
  const t = useT()
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  return (
    <div className="rise flex flex-col gap-6 pb-4 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-8 lg:pt-6 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-10">
      <div className="flex min-w-0 flex-col gap-6">
        {header}

        <ServicePicker
          services={services}
          selectedIds={selectedIds}
          onChange={setSelectedIds}
          continueHref={bookHref}
          /* From `lg` the sticky panel on the right IS the running total, so
             the floating bar would be the same fact twice. */
          totalBarClassName="lg:hidden"
        />

        {details}
      </div>

      {/* A sticky panel taller than the viewport strands its own CTA below the
          fold with no way to reach it, so it scrolls inside itself. */}
      <aside
        aria-label={t('cust.panelTitle')}
        className="hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
      >
        <SalonBookingPanel
          salonId={salonId}
          initialLive={initialLive}
          services={services}
          selectedIds={selectedIds}
          bookHref={bookHref}
        />
      </aside>
    </div>
  )
}

export default SalonScreen
