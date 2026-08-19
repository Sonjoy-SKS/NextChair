'use client'

import { useId, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Check, RotateCcw, Undo2, XCircle } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import {
  approveSalon,
  rejectSalon,
  restoreSalon,
  suspendSalon,
} from '@/lib/actions/admin'
import { REASON_MAX } from '@/lib/validation/admin'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { SalonStatus } from '@/lib/db/schema'
import type { ActionResult } from '@/lib/utils/errors'

/**
 * The four moderation moves, and the reason that travels with them.
 *
 * Every one sits behind a confirm, and every confirm now says what it actually
 * does — the dialog used to reuse the button's own label as its title, so
 * "Suspend" asked "Suspend" and answered nothing. `admin.approveTitle`,
 * `admin.approveBody`, `admin.suspendTitle` and `admin.suspendBody` were sitting
 * unused in the dictionary the whole time; they are wired in here.
 *
 * ⚠ Nothing on this component is authorisation. Each action re-checks the role
 * server-side with `requireAdmin()` and re-checks the salon's current status
 * inside its own WHERE clause, so a rendered button that should not be there
 * changes nothing.
 */

type ReasonMode = 'none' | 'optional' | 'required'

type Decision = {
  id: string
  labelKey: MessageKey
  titleKey: MessageKey
  bodyKey: MessageKey
  toastKey: MessageKey
  variant: 'primary' | 'secondary' | 'destructive'
  Icon: typeof Check
  reason: ReasonMode
  run: (salonId: string, reason: string) => Promise<ActionResult<{ status: SalonStatus }>>
}

const APPROVE: Decision = {
  id: 'approve',
  labelKey: 'admin.approve',
  titleKey: 'admin.approveTitle',
  bodyKey: 'admin.approveBody',
  toastKey: 'admin.approved',
  variant: 'primary',
  Icon: Check,
  reason: 'none',
  run: (salonId) => approveSalon({ salonId }),
}

const REJECT: Decision = {
  id: 'reject',
  labelKey: 'admin.reject',
  titleKey: 'admin.rejectTitle',
  bodyKey: 'admin.rejectBody',
  toastKey: 'admin.rejected',
  variant: 'secondary',
  Icon: Undo2,
  reason: 'required',
  run: (salonId, reason) => rejectSalon({ salonId, reason }),
}

const SUSPEND: Decision = {
  id: 'suspend',
  labelKey: 'admin.suspend',
  titleKey: 'admin.suspendTitle',
  bodyKey: 'admin.suspendBody',
  toastKey: 'admin.suspended',
  variant: 'destructive',
  Icon: XCircle,
  reason: 'optional',
  run: (salonId, reason) => suspendSalon({ salonId, reason }),
}

const RESTORE: Decision = {
  id: 'restore',
  labelKey: 'admin.restore',
  titleKey: 'admin.restoreTitle',
  bodyKey: 'admin.restoreBody',
  toastKey: 'admin.restored',
  variant: 'primary',
  Icon: RotateCcw,
  reason: 'none',
  run: (salonId) => restoreSalon({ salonId }),
}

/**
 * `draft` is empty on purpose, and that is the answer to "why does a draft row
 * have no button". A draft has never been submitted: the owner is still filling
 * it in, and an admin publishing a shop that its owner has not finished
 * describing is not moderation, it is a mistake with a notification attached.
 * The screen says so in words rather than showing nothing.
 */
const BY_STATUS: Record<SalonStatus, Decision[]> = {
  draft: [],
  pending: [APPROVE, REJECT],
  active: [SUSPEND],
  suspended: [RESTORE],
}

export function SalonDecisionBar({
  salonId,
  salonName,
  status,
}: {
  salonId: string
  salonName: string
  status: SalonStatus
}) {
  const t = useT()
  const decisions = BY_STATUS[status]

  return (
    <div className="flex flex-col gap-3">
      {decisions.length === 0 ? (
        <p className="t-body text-slate">{t('admin.draftNote')}</p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {decisions.map((decision) => (
            <DecisionButton
              key={decision.id}
              decision={decision}
              salonId={salonId}
              salonName={salonName}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function DecisionButton({
  decision,
  salonId,
  salonName,
}: {
  decision: Decision
  salonId: string
  salonName: string
}) {
  const t = useT()
  const reasonId = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)
  const [pending, startTransition] = useTransition()

  function confirm() {
    if (pending) return

    const trimmed = reason.trim()
    // Client validation is UX; the action parses the same rule again server-side.
    if (decision.reason === 'required' && trimmed.length < 4) {
      setError('admin.reasonRequired')
      return
    }

    setError(null)
    startTransition(async () => {
      const result = await decision.run(salonId, trimmed)
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }
      setOpen(false)
      setReason('')
      toast.success(t(decision.toastKey))
    })
  }

  const { Icon } = decision

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setError(null)
      }}
    >
      <AlertDialogTrigger
        render={
          <Button
            variant={decision.variant}
            size="lg"
            disabled={pending}
            className="w-full sm:w-auto"
          />
        }
      >
        <Icon aria-hidden />
        {t(decision.labelKey)}
      </AlertDialogTrigger>

      {/* Wider than the 24rem default: this dialog carries a three-row textarea
          the owner will actually read, and 24rem makes writing a reason feel
          like typing into a slot. */}
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{t(decision.titleKey)}</AlertDialogTitle>
          <AlertDialogDescription>
            {salonName} — {t(decision.bodyKey)}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {decision.reason === 'none' ? null : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={reasonId}>
              {t(decision.reason === 'required' ? 'admin.reasonLabel' : 'admin.reasonOptional')}
            </Label>
            <textarea
              id={reasonId}
              rows={3}
              maxLength={REASON_MAX}
              value={reason}
              disabled={pending}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setReason(event.target.value)
                if (error) setError(null)
              }}
              placeholder={t('admin.reasonPlaceholder')}
              /* Matches `components/ui/input`: field radius, brand focus ring,
                 and a tint on invalid — a 1px red hairline is invisible in
                 Dhaka daylight (design-system v2 §1). */
              className="border-line bg-chalk text-ink placeholder:text-slate-soft focus-visible:outline-enamel focus-visible:border-enamel disabled:bg-mirror-deep aria-invalid:border-signal aria-invalid:bg-signal-soft w-full resize-y rounded-[var(--radius-field)] border px-3.5 py-2.5 text-base shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,background-color] duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-60 md:text-[0.9375rem]"
            />
            {error ? (
              /* `signal-ink`, not `signal`: the base hue fails 4.5:1 on white. */
              <p role="alert" className="t-meta text-signal-ink font-medium">
                {t(error)}
              </p>
            ) : null}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel size="lg" disabled={pending}>
            {t('action.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={decision.variant === 'secondary' ? 'primary' : decision.variant}
            size="lg"
            disabled={pending}
            onClick={confirm}
          >
            {t(decision.labelKey)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default SalonDecisionBar
