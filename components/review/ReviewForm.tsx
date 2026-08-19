'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Stars } from './Stars'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { submitReview } from '@/lib/actions/review'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { COMMENT_MAX } from '@/lib/validation/review'
import { cn } from '@/lib/utils'

/**
 * The write half of reviews. The read half — `components/salon/ReviewList` —
 * lives next to the salon page.
 *
 * Nothing here decides whether the review is allowed: `submitReview` re-reads
 * the appointment, compares its `customer_id` with the session and insists the
 * visit is `completed`. This form only has to be honest about the answer.
 */

export type ReviewFormProps = {
  appointmentId: string
  /** Already translated / plain salon name, used for the form's accessible name. */
  salonName?: string
  /** Fired after the review is stored, so a prompt can take itself off screen. */
  onPosted?: () => void
  /** Renders a quiet second button — usually "Not now". Already translated. */
  cancelLabel?: string
  onCancel?: () => void
  className?: string
}

export function ReviewForm({
  appointmentId,
  salonName,
  onPosted,
  cancelLabel,
  onCancel,
  className,
}: ReviewFormProps) {
  const t = useT()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
  const [pending, startTransition] = useTransition()

  const commentId = `review-comment-${appointmentId}`

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    if (rating === 0) {
      // A fact, not a scolding: the one thing still missing.
      setError('review.needRating')
      return
    }
    setError(null)

    startTransition(async () => {
      const result = await submitReview({ appointmentId, rating, comment })
      if (!result.ok) {
        setError(result.message)
        toast.error(t(result.message))
        return
      }
      toast.success(t('review.posted'))
      onPosted?.()
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={salonName ? `${t('review.title')} — ${salonName}` : t('review.title')}
      className={cn('flex flex-col gap-4', className)}
    >
      <Stars
        name={`rating-${appointmentId}`}
        value={rating}
        onChange={(value) => {
          setRating(value)
          setError(null)
        }}
        disabled={pending}
        legend={t('review.rating')}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={commentId}>{t('review.comment')}</Label>
        <textarea
          id={commentId}
          name="comment"
          rows={3}
          maxLength={COMMENT_MAX}
          value={comment}
          disabled={pending}
          onChange={(event) => setComment(event.target.value)}
          placeholder={t('review.commentPlaceholder')}
          className="border-line bg-chalk text-ink placeholder:text-slate focus-visible:outline-ink disabled:bg-mirror w-full resize-y rounded-[var(--radius-card)] border px-3 py-2 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 md:text-[0.9375rem]"
        />
      </div>

      {/* `signal` on chalk is 4.38:1 — under the 4.5:1 floor for 13px text.
          `signal-ink` is 7.4:1 and is the token for signal-as-text. */}
      {error ? (
        <p role="alert" className="t-meta text-signal-ink">
          {t(error)}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {t('review.submit')}
        </Button>
        {cancelLabel && onCancel ? (
          <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
        ) : null}
      </div>
    </form>
  )
}

export default ReviewForm
