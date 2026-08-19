import type { ReactNode } from 'react'
import {
  Building2,
  CalendarClock,
  Check,
  Mail,
  MapPin,
  Phone,
  Scissors,
  UserRound,
  X,
} from 'lucide-react'
import { HoursTable, type HoursRow } from '@/components/salon/HoursTable'
import { getLocaleAndT, getT } from '@/lib/i18n/server'
import { formatMoney } from '@/lib/utils/money'
import type { PublishCheck } from '@/lib/salon/publish'
import { cn } from '@/lib/utils'

/**
 * The panels that make an approval an informed one.
 *
 * All Server Components: the whole point of this screen is that it renders
 * everything an admin needs to judge a shop, and none of it is interactive, so
 * none of it belongs in the client bundle. The single exception is `HoursTable`,
 * which is imported unchanged from the customer's salon page — the admin should
 * be reading the same table the customer will.
 *
 * Money is formatted here and only here (CLAUDE.md rule 1): `priceMinor` is
 * integer paisa everywhere behind this line.
 */

/* ── the tile ───────────────────────────────────────────────────────────── */

export function Tile({
  title,
  note,
  icon,
  children,
  className,
}: {
  /** Already translated. */
  title: string
  /** Already translated. A quiet second line under the heading. */
  note?: string
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('bento flex flex-col gap-4 p-5', className)}>
      <div className="flex flex-col gap-1">
        <h2 className="t-h2 text-ink flex items-center gap-2">
          {icon ? (
            <span className="text-slate flex shrink-0 items-center" aria-hidden>
              {icon}
            </span>
          ) : null}
          {title}
        </h2>
        {note ? <p className="t-meta text-slate">{note}</p> : null}
      </div>
      {children}
    </section>
  )
}

/* ── services ───────────────────────────────────────────────────────────── */

export type AdminService = {
  id: string
  name: string
  nameBn: string | null
  priceMinor: number
  durationMin: number
}

export async function ServicesPanel({
  services,
  hiddenCount,
}: {
  services: AdminService[]
  hiddenCount: number
}) {
  const { locale, t } = await getLocaleAndT()

  return (
    <Tile
      title={t('svc.title')}
      note={hiddenCount > 0 ? t('admin.hiddenServices', { n: hiddenCount }) : undefined}
      icon={<Scissors className="size-4" aria-hidden />}
    >
      {services.length === 0 ? (
        <p className="t-body text-amber-ink">{t('admin.noServices')}</p>
      ) : (
        <ul className="flex flex-col">
          {services.map((service) => (
            <li
              key={service.id}
              className="border-line flex min-h-11 items-center justify-between gap-4 border-b py-2.5 last:border-b-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="t-body text-ink break-words">{service.name}</span>
                {service.nameBn ? (
                  <span className="t-meta text-slate break-words">{service.nameBn}</span>
                ) : null}
              </span>

              <span className="flex shrink-0 items-baseline gap-3">
                <span className="t-meta text-slate t-num">
                  {t('salon.durationMin', { n: service.durationMin })}
                </span>
                <span className="t-num text-ink text-base">
                  {formatMoney(service.priceMinor, locale)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  )
}

/* ── chairs ─────────────────────────────────────────────────────────────── */

export async function ChairsPanel({ chairs }: { chairs: { id: string; name: string }[] }) {
  const t = await getT()

  return (
    <Tile title={t('staff.title')} icon={<UserRound className="size-4" aria-hidden />}>
      {chairs.length === 0 ? (
        <p className="t-body text-amber-ink">{t('admin.noChairs')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {chairs.map((chair) => (
            <li
              key={chair.id}
              className="t-meta border-line bg-mirror text-ink rounded-pill border px-3 py-1.5"
            >
              {chair.name}
            </li>
          ))}
        </ul>
      )}
    </Tile>
  )
}

/* ── hours ──────────────────────────────────────────────────────────────── */

export async function HoursPanel({
  hours,
  todayWeekday,
}: {
  hours: HoursRow[]
  todayWeekday: number
}) {
  const t = await getT()

  return (
    <Tile title={t('hours.title')} icon={<CalendarClock className="size-4" aria-hidden />}>
      <HoursTable hours={hours} todayWeekday={todayWeekday} />
    </Tile>
  )
}

/* ── owner and contact ──────────────────────────────────────────────────── */

export async function ContactPanel({
  ownerName,
  ownerEmail,
  ownerPhone,
  shopPhone,
  address,
  about,
}: {
  ownerName: string
  ownerEmail: string
  ownerPhone: string | null
  shopPhone: string | null
  address: string | null
  about: string | null
}) {
  const t = await getT()

  return (
    <Tile title={t('admin.contactHead')} icon={<Building2 className="size-4" aria-hidden />}>
      <p className="t-body text-ink flex items-center gap-2">
        <UserRound className="text-slate size-4 shrink-0" aria-hidden />
        {t('admin.owner', { name: ownerName })}
      </p>

      <dl className="flex flex-col gap-2.5">
        <Fact
          icon={<Mail className="size-4" aria-hidden />}
          label={t('admin.ownerEmail')}
          value={ownerEmail}
          href={`mailto:${ownerEmail}`}
        />
        <Fact
          icon={<Phone className="size-4" aria-hidden />}
          label={t('admin.ownerPhone')}
          value={ownerPhone ?? t('admin.notSet')}
          href={ownerPhone ? `tel:${ownerPhone}` : undefined}
        />
        <Fact
          icon={<Phone className="size-4" aria-hidden />}
          label={t('admin.shopPhone')}
          value={shopPhone ?? t('admin.notSet')}
          href={shopPhone ? `tel:${shopPhone}` : undefined}
        />
        <Fact
          icon={<MapPin className="size-4" aria-hidden />}
          label={t('admin.addressHead')}
          value={address ?? t('admin.notSet')}
        />
      </dl>

      {about ? (
        <div className="border-line flex flex-col gap-1 border-t pt-3">
          <h3 className="t-print text-slate">{t('salon.about')}</h3>
          <p className="t-body text-ink break-words">{about}</p>
        </div>
      ) : null}
    </Tile>
  )
}

function Fact({
  icon,
  label,
  value,
  href,
}: {
  icon: ReactNode
  /** Already translated. */
  label: string
  value: string
  href?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="t-meta text-slate flex min-w-0 items-center gap-2">
        <span className="shrink-0" aria-hidden>
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd className="t-meta text-ink min-w-0 text-right break-words">
        {href ? (
          <a href={href} className="hover:text-enamel-ink underline underline-offset-4">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

/* ── publish checklist ──────────────────────────────────────────────────── */

export async function ChecklistPanel({ checks }: { checks: PublishCheck[] }) {
  const t = await getT()

  return (
    <Tile title={t('admin.checklistHead')} icon={<Check className="size-4" aria-hidden />}>
      <ul className="flex flex-col gap-2">
        {checks.map((check) => (
          <li key={check.key} className="flex min-h-11 items-center gap-3">
            <span
              aria-hidden
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-pill',
                check.done ? 'bg-enamel-soft text-enamel-ink' : 'bg-signal-soft text-signal-ink',
              )}
            >
              {check.done ? <Check className="size-3.5" /> : <X className="size-3.5" />}
            </span>
            <span className={cn('t-body flex-1', check.done ? 'text-slate' : 'text-ink')}>
              {t(check.messageKey)}
            </span>
            <span className={cn('t-print', check.done ? 'text-slate' : 'text-signal-ink')}>
              {t(check.done ? 'admin.checkDone' : 'admin.checkMissing')}
            </span>
          </li>
        ))}
      </ul>
    </Tile>
  )
}

/* ── booking rules ──────────────────────────────────────────────────────── */

export async function RulesPanel({
  autoConfirm,
  acceptsWalkins,
  isOpenNow,
  slotStepMin,
  bufferMin,
  minLeadMin,
}: {
  autoConfirm: boolean
  acceptsWalkins: boolean
  isOpenNow: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
}) {
  const t = await getT()

  const lines = [
    t(isOpenNow ? 'admin.switchOn' : 'admin.switchOff'),
    t(autoConfirm ? 'admin.autoConfirmOn' : 'admin.autoConfirmOff'),
    t(acceptsWalkins ? 'salon.acceptsWalkins' : 'salon.noWalkins'),
    t('admin.slotStep', { n: slotStepMin }),
    t('admin.buffer', { n: bufferMin }),
    t('admin.minLead', { n: minLeadMin }),
  ]

  return (
    <Tile title={t('admin.rulesHead')} icon={<CalendarClock className="size-4" aria-hidden />}>
      <ul className="flex flex-col gap-1.5">
        {lines.map((line, index) => (
          <li key={index} className="t-body text-slate">
            {line}
          </li>
        ))}
      </ul>
    </Tile>
  )
}

/* ── moderation history ─────────────────────────────────────────────────── */

export type HistoryEntry = {
  id: string
  title: string
  body: string | null
  /** Already formatted on the server. */
  when: string
}

export async function HistoryPanel({ entries }: { entries: HistoryEntry[] }) {
  const t = await getT()

  return (
    <Tile
      title={t('admin.historyHead')}
      note={t('admin.historyNote')}
      icon={<CalendarClock className="size-4" aria-hidden />}
    >
      {entries.length === 0 ? (
        <p className="t-body text-slate">{t('admin.historyEmpty')}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {entries.map((entry) => (
            <li key={entry.id} className="border-line flex flex-col gap-0.5 border-l-2 pl-3">
              <p className="t-body text-ink">{entry.title}</p>
              {entry.body ? (
                <p className="t-meta text-slate break-words">{entry.body}</p>
              ) : null}
              <p className="t-meta text-slate">{entry.when}</p>
            </li>
          ))}
        </ol>
      )}
    </Tile>
  )
}
