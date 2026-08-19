'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, Mail, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Section } from './Section'
import { updateProfile } from '@/lib/actions/profile'
import { NAME_MAX, PHONE_MAX } from '@/lib/validation/profile'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'

/**
 * The two fields the salon actually sees, and the one that cannot move.
 *
 * Nothing here is a source of truth: `updateProfile` takes the user id from the
 * session and ignores anything this form might claim about who it belongs to
 * (CLAUDE.md rule 11). The Save button stays disabled until something changes,
 * so the common visit to this screen — read it, change nothing, leave — never
 * offers an action that would do nothing.
 *
 * The sign-in email sits at the top of this card rather than on a separate
 * identity plate: it is one of the three things written on this account, so it
 * belongs beside the other two. It is READ-ONLY on purpose — Better Auth owns
 * it, it is the sign-in credential, and changing it is a verification flow this
 * app does not have. The row says so, with a lock, rather than offering a box
 * that would be a lie.
 */

export type DetailsFormProps = {
  name: string
  phone: string | null
  /** The sign-in credential. Shown, never editable here. */
  email: string
  stagger?: string
}

export function DetailsForm({
  name: initialName,
  phone: initialPhone,
  email,
  stagger,
}: DetailsFormProps) {
  const t = useT()
  const router = useRouter()

  const [name, setName] = useState(initialName)
  const [phone, setPhone] = useState(initialPhone ?? '')
  const [fieldErrors, setFieldErrors] = useState<Record<string, MessageKey>>({})
  const [saving, startSaving] = useTransition()

  const dirty = name !== initialName || phone !== (initialPhone ?? '')

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setFieldErrors({})

    startSaving(async () => {
      const result = await updateProfile({ name, phone })
      if (!result.ok) {
        setFieldErrors(result.fields ?? {})
        toast.error(t(result.message))
        return
      }
      toast.success(t('action.saved'))
      router.refresh()
    })
  }

  return (
    <Section
      title={t('profile.details')}
      lead={t('profile.detailsLead')}
      icon={<UserRound aria-hidden="true" />}
      stagger={stagger}
    >
      <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
        <div className="bg-mirror rounded-card flex min-h-14 items-start gap-3 p-3.5">
          <Mail aria-hidden="true" className="text-slate mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="t-print text-slate flex items-center gap-1">
              {t('profile.emailRow')}
              <Lock aria-hidden="true" className="size-3" />
            </p>
            <p className="t-body text-ink break-all">{email}</p>
            <p className="t-meta text-slate pt-0.5">{t('profile.emailLocked')}</p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-name">{t('auth.name')}</Label>
          <Input
            id="profile-name"
            name="name"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="name"
            disabled={saving}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'profile-name-error' : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          {/* `-ink`, not the base hue: `signal` on chalk is 4.38:1, which fails
              4.5:1 for 13px body text. `signal-ink` is 7.4:1. */}
          {fieldErrors.name ? (
            <p id="profile-name-error" role="alert" className="t-meta text-signal-ink">
              {t(fieldErrors.name)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-phone">{t('auth.phone')}</Label>
          <Input
            id="profile-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            value={phone}
            maxLength={PHONE_MAX}
            autoComplete="tel"
            placeholder="01712345678"
            disabled={saving}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={
              fieldErrors.phone ? 'profile-phone-error' : 'profile-phone-hint'
            }
            onChange={(event) => setPhone(event.target.value)}
          />
          {fieldErrors.phone ? (
            <p id="profile-phone-error" role="alert" className="t-meta text-signal-ink">
              {t(fieldErrors.phone)}
            </p>
          ) : (
            <p id="profile-phone-hint" className="t-meta text-slate">
              {t('auth.phoneHint')}
            </p>
          )}
        </div>

        <div className="border-line-soft flex items-center gap-3 border-t pt-4">
          <Button type="submit" disabled={saving || !dirty}>
            {t('action.save')}
          </Button>
          {dirty ? <span className="t-meta text-slate">{t('profile.unsaved')}</span> : null}
        </div>
      </form>
    </Section>
  )
}

export default DetailsForm
