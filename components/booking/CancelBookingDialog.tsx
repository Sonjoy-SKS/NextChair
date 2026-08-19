'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { cancelByCustomer } from '@/lib/actions/booking'
import { CUSTOMER_CANCEL_LEAD_MIN } from '@/lib/availability/constants'
import { useLocale } from '@/lib/i18n/client'
import { MINUTE_MS } from '@/lib/utils/time'

/**
 * A destructive action is always behind a confirm (design-system §6).
 *
 * The ≥60-minute rule is enforced on the SERVER — this component only makes the
 * outcome legible: past the cutoff the trigger explains why and points at the
 * phone, instead of offering a button that will fail.
 */

export type CancelBookingDialogProps = {
  appointmentId: string
  /** ISO instant. Only used to pre-empt the server's rule with a better message. */
  startsAt: string
  /**
   * The SERVER's clock, in ms. Passed in rather than read from `Date.now()`
   * so this component stays pure — and so a phone with a wrong clock cannot
   * decide whether the 60-minute rule has passed.
   */
  nowMs: number
  /** `ghost` on the ticket, `secondary` in the list. */
  variant?: 'ghost' | 'secondary'
  size?: 'sm' | 'md'
}

export function CancelBookingDialog({
  appointmentId,
  startsAt,
  nowMs,
  variant = 'ghost',
  size = 'md',
}: CancelBookingDialogProps) {
  const { t } = useLocale()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isPending, setPending] = useState(false)

  const tooLate = Date.parse(startsAt) - nowMs < CUSTOMER_CANCEL_LEAD_MIN * MINUTE_MS

  async function confirmCancel() {
    setPending(true)
    const result = await cancelByCustomer(appointmentId)
    setPending(false)

    if (result.ok) {
      setOpen(false)
      toast.success(t('ticket.cancelled'))
      router.refresh()
      return
    }

    // Never a generic "Error": the dictionary key says what happened.
    toast.error(t(result.message))
    if (result.code === 'TOO_LATE') setOpen(false)
  }

  if (tooLate) {
    return (
      <p className="t-meta text-slate">{t('ticket.cancelTooLate')}</p>
    )
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button variant={variant} size={size} className="text-slate">
            {t('ticket.cancelBooking')}
          </Button>
        }
      />

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('ticket.cancelTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('ticket.cancelBody')}</AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('ticket.cancelKeep')}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={() => void confirmCancel()}
          >
            {t('ticket.cancelConfirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default CancelBookingDialog
