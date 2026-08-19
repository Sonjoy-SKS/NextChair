'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { ReviewForm } from './ReviewForm'
import { useT } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * Shown after a finished visit — on the past tab of `/bookings` and on the
 * profile screen — and never more than once.
 *
 * Two things stop it nagging:
 *   • the server only offers appointments that have no review yet, so posting
 *     one removes it for good, on every device;
 *   • "Close" writes a flag to localStorage, so a customer who does not want to
 *     review this visit never sees the card again on this browser.
 *
 * localStorage is an external store, so it is read through
 * `useSyncExternalStore` rather than an effect: the server snapshot is
 * "dismissed", which means a card that was closed earlier never flashes on
 * screen before the flag is read.
 */

export type ReviewPromptProps = {
  appointmentId: string
  /** The shop's own name — never translated. */
  salonName: string
  className?: string
}

const storageKey = (appointmentId: string) => `nc:review-dismissed:${appointmentId}`

const listeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  // Another tab dismissing the same prompt counts too.
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function readDismissed(appointmentId: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(appointmentId)) === '1'
  } catch {
    // Private mode, or storage turned off. Showing the prompt is the safe default.
    return false
  }
}

function dismiss(appointmentId: string): void {
  try {
    window.localStorage.setItem(storageKey(appointmentId), '1')
  } catch {
    // Nothing to do — the server-side "already reviewed" check still holds.
  }
  listeners.forEach((notify) => notify())
}

export function ReviewPrompt({ appointmentId, salonName, className }: ReviewPromptProps) {
  const t = useT()

  const dismissed = useSyncExternalStore(
    subscribe,
    useCallback(() => readDismissed(appointmentId), [appointmentId]),
    // On the server there is no localStorage, so assume dismissed and let the
    // client decide. Better a card that appears late than one that flickers.
    () => true,
  )

  if (dismissed) return null

  return (
    <section
      aria-labelledby={`review-prompt-${appointmentId}`}
      className={cn('bento sheen relative flex flex-col gap-4 p-5', className)}
    >
      {/* A hairline of brand along the top edge — this is the one card on the
          screen asking for something, so it earns a little more presence than
          the settings sections around it, without becoming a banner. */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: 'var(--gradient-brand)' }}
      />

      <div className="flex flex-col gap-1">
        <h2 id={`review-prompt-${appointmentId}`} className="t-h2 text-ink">
          {t('review.title')}
        </h2>
        <p className="t-body text-slate">
          <span className="text-ink font-medium">{salonName}</span> · {t('review.body')}
        </p>
      </div>

      <ReviewForm
        appointmentId={appointmentId}
        salonName={salonName}
        onPosted={() => {
          // Belt and braces: the revalidated page drops this card anyway, but
          // the flag means it cannot flash back in the meantime.
          dismiss(appointmentId)
        }}
        cancelLabel={t('review.notNow')}
        onCancel={() => dismiss(appointmentId)}
      />
    </section>
  )
}

export default ReviewPrompt
