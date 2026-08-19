'use client'

import Link from 'next/link'
import { CalendarClock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ServiceOption } from '@/components/salon/ServicePicker'
import type { MessageKey } from '@/lib/i18n'
import { useLocale } from '@/lib/i18n/client'
import { MAX_NOTES_LEN } from '@/lib/validation/booking'
import { formatMoney } from '@/lib/utils/money'
import { formatDateTime } from '@/lib/utils/time'

/**
 * Step 3 (design-system §5.3).
 *
 * The total shown here is built from the SERVER's own service rows, handed down
 * with the page — the client never invents a price and never sends one back.
 * The authoritative number is recomputed once more inside the booking
 * transaction, and it is that one the ticket prints.
 */

export type ConfirmStepProps = {
  /** The chosen services, in the order the customer picked them. */
  services: ServiceOption[]
  /** ISO instant of the chosen slot. */
  startsAt: string
  timezone: string
  /** Cleaning and setup time the shop adds to every booking. */
  bufferMin: number
  /** Rendered with `{ n: minLeadMin }`, which is all any of these keys need. */
  minLeadMin: number
  notes: string
  onNotesChange: (notes: string) => void
  onBack: () => void
  onConfirm: () => void
  isPending: boolean
  isLoggedIn: boolean
  loginHref: string
  errorKey: MessageKey | null
}

export function ConfirmStep({
  services,
  startsAt,
  timezone,
  bufferMin,
  minLeadMin,
  notes,
  onNotesChange,
  onBack,
  onConfirm,
  isPending,
  isLoggedIn,
  loginHref,
  errorKey,
}: ConfirmStepProps) {
  const { t, n, locale } = useLocale()

  const totalMinor = services.reduce((sum, service) => sum + service.priceMinor, 0)
  const totalMin = services.reduce((sum, service) => sum + service.durationMin, 0) + bufferMin

  return (
    <div className="flex flex-col gap-5">
      {/* The chosen time is the fact the customer is checking, so it leads. */}
      <section
        className="rounded-tile text-chalk sheen flex items-center gap-3 px-5 py-4 shadow-[var(--shadow-md)]"
        style={{ background: 'var(--gradient-ink)' }}
      >
        <CalendarClock className="size-5 shrink-0 opacity-80" aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span className="t-print opacity-75">{t('book.chosenTime')}</span>
          <span className="t-h2 t-num truncate">
            {formatDateTime(new Date(startsAt), timezone, locale)}
          </span>
        </span>
      </section>

      <section className="bento flex flex-col gap-3 p-4">
        <ul className="flex flex-col gap-2.5">
          {services.map((service) => (
            <li key={service.id} className="flex items-baseline justify-between gap-3">
              <span className="t-body text-ink min-w-0 truncate">
                {locale === 'bn' && service.nameBn ? service.nameBn : service.name}
              </span>
              <span className="t-meta text-slate t-num shrink-0">
                {t('salon.durationMin', { n: n(service.durationMin) })}
              </span>
              <span className="t-num t-body text-ink w-20 shrink-0 text-right">
                {formatMoney(service.priceMinor, locale)}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-line flex items-baseline justify-between gap-3 border-t pt-3">
          <span className="t-print text-slate">{t('book.total')}</span>
          <span className="t-serial text-ink">{formatMoney(totalMinor, locale)}</span>
        </div>

        <p className="t-meta text-slate t-num">
          {t('salon.durationMin', { n: n(totalMin) })}
        </p>

        <p className="t-meta text-slate">{t('book.payAtShop')}</p>
      </section>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="booking-notes" className="t-meta text-slate">
          {t('book.notes')}
        </label>
        <textarea
          id="booking-notes"
          value={notes}
          maxLength={MAX_NOTES_LEN}
          rows={2}
          placeholder={t('book.notesPlaceholder')}
          onChange={(event) => onNotesChange(event.target.value)}
          /* `text-base` below `md`, not `.t-body`: iOS zooms the whole viewport
             when a focused field is under 16px, which on a 360px screen throws
             the booking flow sideways mid-typing. Every other field in the app
             already steps down from 16px at `md`; this one did not. */
          className="border-line bg-chalk rounded-card text-ink placeholder:text-slate min-h-11 w-full resize-none border px-3 py-2 text-base shadow-[var(--shadow-xs)] md:text-[0.9375rem]"
        />
      </div>

      {/* Errors state what happened and what to do; they do not apologise (§7.4). */}
      {errorKey ? (
        <p
          role="alert"
          className="bg-signal-soft text-signal-ink rounded-card t-body px-4 py-3"
        >
          {t(errorKey, { n: n(minLeadMin) })}
        </p>
      ) : null}

      {isLoggedIn ? (
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onBack} disabled={isPending}>
            {t('action.back')}
          </Button>
          <Button
            type="button"
            size="lg"
            className="flex-1"
            onClick={onConfirm}
            disabled={isPending}
          >
            {t('book.confirmCta')}
          </Button>
        </div>
      ) : (
        // Send them to log in BEFORE they tap Confirm and lose the whole flow.
        <div className="bento flex flex-col gap-2 p-4">
          <p className="t-h2 text-ink">{t('book.loginFirst')}</p>
          <p className="t-body text-slate">{t('book.loginFirstBody')}</p>
          <Button
            size="lg"
            className="mt-1"
            render={<Link href={loginHref}>{t('auth.login')}</Link>}
          />
        </div>
      )}
    </div>
  )
}

export default ConfirmStep
