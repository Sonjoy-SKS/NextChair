'use client'

import { useId, useRef, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { QuietSection } from './Section'
import { changePassword } from '@/lib/actions/profile'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/validation/profile'
import { useLocale } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'

/**
 * Change password.
 *
 * ⚠ The write goes through Better Auth's `changePassword` inside the Server
 * Action. This component never sees a hash, and nothing in this app writes the
 * `account` table by hand: the hashing parameters and the verify-and-rehash
 * path belong to the library.
 *
 * It sits in the quiet tier with the device list, shut by default, for the same
 * reason: the common visit to this screen is not a password change, and three
 * empty password boxes near the top of a settings column look like a login form
 * that failed. The disclosure now belongs to `QuietSection` rather than being
 * hand-rolled here, which also removed the header button that only existed to
 * open a panel — the header row IS the control.
 */

export type PasswordCardProps = {
  /**
   * Whether an email+password credential exists for this account. Read from the
   * `account` table on the server — if it is false there is genuinely nothing
   * to change, and offering the form would be a dead end.
   */
  hasPassword: boolean
  stagger?: string
}

export function PasswordCard({ hasPassword, stagger }: PasswordCardProps) {
  const { t, n } = useLocale()
  const router = useRouter()
  const fieldId = useId()

  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [signOutOthers, setSignOutOthers] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<Record<string, MessageKey>>({})
  const [saving, startSaving] = useTransition()
  const firstFieldRef = useRef<HTMLInputElement>(null)

  function reset() {
    setCurrent('')
    setNext('')
    setConfirm('')
    setSignOutOthers(false)
    setReveal(false)
    setErrors({})
  }

  function toggle(nextOpen: boolean) {
    if (!nextOpen) {
      setOpen(false)
      reset()
      return
    }
    setOpen(true)
    // The disclosure is a control, so focus follows it. One frame is enough for
    // `Collapse` to have mounted the field.
    requestAnimationFrame(() => firstFieldRef.current?.focus())
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setErrors({})

    startSaving(async () => {
      const result = await changePassword({
        currentPassword: current,
        newPassword: next,
        confirmPassword: confirm,
        signOutOthers,
      })

      if (!result.ok) {
        setErrors(result.fields ?? {})
        toast.error(t(result.message))
        return
      }

      toast.success(
        result.signedOut > 0
          ? t('profile.pwChangedAndSignedOut', { n: n(result.signedOut) })
          : t('profile.pwChanged'),
      )
      setOpen(false)
      reset()
      router.refresh()
    })
  }

  if (!hasPassword) {
    return (
      <QuietSection
        title={t('profile.password')}
        summary={t('profile.passwordLead')}
        icon={<KeyRound aria-hidden="true" />}
        open={false}
        onOpenChange={() => {}}
        collapsible={false}
        stagger={stagger}
      >
        <p className="t-body text-slate">{t('profile.pwNoCredential')}</p>
      </QuietSection>
    )
  }

  return (
    <QuietSection
      title={t('profile.password')}
      summary={t('profile.passwordIdle')}
      icon={<KeyRound aria-hidden="true" />}
      open={open}
      onOpenChange={toggle}
      stagger={stagger}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <PasswordField
          id={`${fieldId}-current`}
          ref={firstFieldRef}
          label={t('profile.currentPassword')}
          value={current}
          reveal={reveal}
          autoComplete="current-password"
          disabled={saving}
          error={errors.currentPassword}
          errorText={errors.currentPassword ? t(errors.currentPassword) : undefined}
          onChange={setCurrent}
        />

        <PasswordField
          id={`${fieldId}-new`}
          label={t('profile.newPassword')}
          value={next}
          reveal={reveal}
          autoComplete="new-password"
          disabled={saving}
          error={errors.newPassword}
          errorText={errors.newPassword ? t(errors.newPassword) : undefined}
          hint={t('profile.pwRule', {
            min: n(PASSWORD_MIN),
            max: n(PASSWORD_MAX),
          })}
          onChange={setNext}
        />

        <PasswordField
          id={`${fieldId}-confirm`}
          label={t('profile.confirmPassword')}
          value={confirm}
          reveal={reveal}
          autoComplete="new-password"
          disabled={saving}
          error={errors.confirmPassword}
          errorText={errors.confirmPassword ? t(errors.confirmPassword) : undefined}
          onChange={setConfirm}
        />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* A show/hide toggle is not decoration on a 360px phone in
              daylight: it is the difference between a typo and a lockout. */}
          <button
            type="button"
            onClick={() => setReveal((value) => !value)}
            className="t-meta text-slate hover:text-ink focus-visible:outline-enamel inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-field)] px-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {reveal ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
            {reveal ? t('profile.pwHide') : t('profile.pwShow')}
          </button>

          <Label
            htmlFor={`${fieldId}-others`}
            className="text-ink inline-flex min-h-11 cursor-pointer items-center gap-2.5"
          >
            <Checkbox
              id={`${fieldId}-others`}
              checked={signOutOthers}
              disabled={saving}
              onCheckedChange={(value) => setSignOutOthers(value === true)}
            />
            <span className="t-body">{t('profile.pwSignOutOthers')}</span>
          </Label>
        </div>

        <div className="border-line-soft flex flex-wrap gap-2 border-t pt-4">
          <Button type="submit" disabled={saving}>
            {t('profile.changePassword')}
          </Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => toggle(false)}>
            {t('action.cancel')}
          </Button>
        </div>
      </form>
    </QuietSection>
  )
}

function PasswordField({
  id,
  ref,
  label,
  value,
  reveal,
  autoComplete,
  disabled,
  error,
  errorText,
  hint,
  onChange,
}: {
  id: string
  ref?: React.Ref<HTMLInputElement>
  label: string
  value: string
  reveal: boolean
  autoComplete: 'current-password' | 'new-password'
  disabled: boolean
  error?: MessageKey
  errorText?: string
  hint?: string
  onChange: (value: string) => void
}) {
  const describedBy = errorText ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        ref={ref}
        type={reveal ? 'text' : 'password'}
        value={value}
        autoComplete={autoComplete}
        maxLength={PASSWORD_MAX}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      />
      {errorText ? (
        <p id={`${id}-error`} role="alert" className="t-meta text-signal-ink">
          {errorText}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="t-meta text-slate">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export default PasswordCard
