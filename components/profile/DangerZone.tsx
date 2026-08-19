'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Trash2 } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { QuietSection } from './Section'
import { authClient } from '@/lib/auth/client'
import { deleteAccount } from '@/lib/actions/profile'
import { useLocale } from '@/lib/i18n/client'

/**
 * Delete the account, for real.
 *
 * WHAT THIS SCREEN PROMISES, and why it is true:
 *
 *   GONE — the sign-in, the name and phone on the account, every notification,
 *          and every signed-in device. `session`, `account` and `notifications`
 *          all cascade off `user`.
 *   KEPT — the salon's own record of visits that already happened.
 *          `appointments.customer_id` and `reviews.customer_id` are ON DELETE
 *          SET NULL, and the date, serial, services, prices and the name and
 *          number given to the shop at the time are SNAPSHOT columns. The
 *          salon's books do not change retroactively. The dialog says this in
 *          the customer's own language rather than leaving them to find out.
 *
 * The block conditions are computed on the server and re-checked inside the
 * action; this component only makes them legible, so nobody is offered a button
 * that is going to fail.
 *
 * Confirmation is the account's own email, typed out. A checkbox is not a
 * decision, and "type DELETE" is an English word in a Bangla interface.
 */

export type DangerZoneProps = {
  email: string
  /** Deleting an owner would CASCADE their salon away. Refused, with a reason. */
  ownsSalon: boolean
  /** A chair is being held right now. Cancel it first. */
  hasLiveBooking: boolean
  stagger?: string
}

export function DangerZone({ email, ownsSalon, hasLiveBooking, stagger }: DangerZoneProps) {
  const { t } = useLocale()
  const router = useRouter()

  const [expanded, setExpanded] = useState(false)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [pending, startPending] = useTransition()

  const blockedKey = ownsSalon
    ? 'profile.deleteBlockedOwner'
    : hasLiveBooking
      ? 'profile.deleteBlockedUpcoming'
      : null

  const matches = typed.trim().toLowerCase() === email.trim().toLowerCase()

  function confirmDelete() {
    if (pending || !matches) return
    startPending(async () => {
      const result = await deleteAccount({ confirmEmail: typed })
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }

      setOpen(false)
      toast.success(t('profile.deleted'))
      // The session rows went with the user row, so the cookie is already dead.
      // This only clears it locally; a failure here is not worth surfacing.
      try {
        await authClient.signOut()
      } catch {
        // Signing out of an account that no longer exists is expected.
      }
      router.replace('/')
      router.refresh()
    })
  }

  return (
    <QuietSection
      title={t('profile.danger')}
      summary={t('profile.dangerLead')}
      icon={<AlertTriangle aria-hidden="true" />}
      tone="danger"
      open={expanded}
      onOpenChange={setExpanded}
      stagger={stagger}
    >
      <div className="flex flex-col gap-3">
        <p className="t-body text-slate">{t('profile.deleteWhatGoes')}</p>
        <p className="bg-mirror rounded-card t-meta text-slate p-3.5">
          {t('profile.deleteWhatStays')}
        </p>

        {blockedKey ? (
          <p
            role="status"
            className="bg-signal-soft text-signal-ink rounded-card t-body p-3.5"
          >
            {t(blockedKey)}
          </p>
        ) : (
          <AlertDialog
            open={open}
            onOpenChange={(next) => {
              setOpen(next)
              if (!next) setTyped('')
            }}
          >
            <AlertDialogTrigger
              render={
                <Button variant="destructive" className="self-start">
                  <Trash2 aria-hidden="true" />
                  {t('profile.deleteAccount')}
                </Button>
              }
            />

            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('profile.deleteTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('profile.deleteWhatGoes')}
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="flex flex-col gap-3">
                <p className="bg-mirror rounded-card t-meta text-slate p-3">
                  {t('profile.deleteWhatStays')}
                </p>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="delete-confirm">
                    {t('profile.deleteConfirmLabel', { email })}
                  </Label>
                  <Input
                    id="delete-confirm"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={typed}
                    disabled={pending}
                    aria-invalid={typed.length > 0 && !matches}
                    aria-describedby={
                      typed.length > 0 && !matches ? 'delete-confirm-error' : undefined
                    }
                    onChange={(event) => setTyped(event.target.value)}
                  />
                  {typed.length > 0 && !matches ? (
                    <p
                      id="delete-confirm-error"
                      role="alert"
                      className="t-meta text-signal-ink"
                    >
                      {t('profile.deleteMismatch')}
                    </p>
                  ) : null}
                </div>
              </div>

              <AlertDialogFooter>
                <AlertDialogCancel disabled={pending}>
                  {t('action.cancel')}
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={pending || !matches}
                  onClick={confirmDelete}
                >
                  {t('profile.deleteConfirm')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </QuietSection>
  )
}

export default DangerZone
