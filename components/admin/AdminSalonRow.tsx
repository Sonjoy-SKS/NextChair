'use client'

import Link from 'next/link'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { LiftCard, StaggerItem } from '@/components/motion'
import { StatChip } from '@/components/common/StatChip'
import { SalonStatusPill } from './SalonStatusPill'
import { STATUS_LABEL_KEY } from './statusLabels'
import { useT } from '@/lib/i18n/client'
import type { SalonStatus } from '@/lib/db/schema'

/**
 * One salon, one row, one destination.
 *
 * ⚠ There is deliberately NO approve button here any more. The old list let an
 * admin publish a salon while seeing four facts about it — name, area, owner,
 * two counts — and nothing else: not the prices, not the hours, not where the
 * pin actually landed. That is a blind decision, and the fix is not a better
 * button, it is making the decision live on a screen that shows the shop. So
 * the row's whole job is triage: what state is it in, is it complete, open it.
 *
 * Latin digits on purpose (design-system §3): the panel is read while working.
 */

export type AdminSalon = {
  id: string
  name: string
  area: string | null
  city: string | null
  status: SalonStatus
  ownerName: string
  ownerEmail: string
  serviceCount: number
  staffCount: number
  hasPin: boolean
}

export function AdminSalonRow({ salon }: { salon: AdminSalon }) {
  const t = useT()

  const incomplete = salon.serviceCount === 0 || salon.staffCount === 0 || !salon.hasPin
  const place = [salon.area, salon.city].filter(Boolean).join(', ')

  return (
    <StaggerItem as="li">
      <LiftCard>
        <Link
          href={`/admin/salons/${salon.id}`}
          aria-label={t('admin.openSalon', { name: salon.name })}
          className="bento hover:border-enamel/40 flex min-h-16 flex-col gap-3 p-4 transition-colors duration-150 sm:grid sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1.8fr)_auto_auto] sm:items-center sm:gap-4"
        >
          {/* ── who ─────────────────────────────────────────────────────── */}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="t-h2 text-ink break-words">{salon.name}</span>
            {place ? <span className="t-meta text-slate break-words">{place}</span> : null}
          </span>

          {/* ── owner ───────────────────────────────────────────────────── */}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="t-meta text-ink truncate">{salon.ownerName}</span>
            <span className="t-meta text-slate truncate">{salon.ownerEmail}</span>
          </span>

          {/* ── completeness ────────────────────────────────────────────── */}
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <StatChip label={t('svc.title')} value={salon.serviceCount} />
            <StatChip label={t('staff.title')} value={salon.staffCount} />
            {incomplete ? (
              <span className="t-meta text-amber-ink inline-flex items-center gap-1">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                {t('admin.checkMissing')}
              </span>
            ) : null}
          </span>

          {/* ── state + the way in ──────────────────────────────────────── */}
          <span className="flex items-center justify-between gap-2 sm:justify-end">
            <SalonStatusPill
              status={salon.status}
              label={t(STATUS_LABEL_KEY[salon.status])}
            />
            <ChevronRight className="text-slate size-5 shrink-0" aria-hidden />
          </span>
        </Link>
      </LiftCard>
    </StaggerItem>
  )
}

export default AdminSalonRow
