'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Scissors, Store, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '@/lib/auth/client'
import { landingPath, promoteToOwner } from '@/lib/actions/auth'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import {
  fieldErrors,
  mapAuthError,
  signupSchema,
  type SignupRole,
} from '@/lib/validation/auth'
import { cn } from '@/lib/utils'

/**
 * Two accounts come out of one form. The choice is two cards rather than a
 * select, because it is the only decision on the screen that changes what the
 * app is for — and because `?as=owner` arrives from the marketing page with the
 * answer already given.
 *
 * ⚠ The role is NOT sent to the signup endpoint. `auth.ts` marks `role` as
 * `input: false` precisely so a crafted request cannot ask for one; an owner is
 * made afterwards by `promoteToOwner()`, which reads the user from the session
 * and will only ever go customer → owner.
 */
export function SignupForm({ initialRole, next }: { initialRole: SignupRole; next?: string }) {
  const t = useT()
  const router = useRouter()

  const [role, setRole] = useState<SignupRole>(initialRole)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<MessageKey | null>(null)
  const [fields, setFields] = useState<Record<string, MessageKey>>({})

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    setFormError(null)
    const parsed = signupSchema.safeParse({ name, email, phone, password })
    if (!parsed.success) {
      setFields(fieldErrors(parsed.error))
      return
    }
    setFields({})
    setPending(true)

    try {
      const result = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        // `phone` is an additionalField on the user, and it is the whole reason
        // the shop can call back when the queue moves.
        phone: parsed.data.phone ?? undefined,
      })

      if (result.error) {
        setFormError(mapAuthError(result.error))
        setPending(false)
        return
      }

      if (role === 'owner') {
        const promoted = await promoteToOwner()
        if (!promoted.ok) {
          // The account exists — saying "sign up failed" here would be a lie.
          // Send them to onboarding; the dashboard guard re-checks the role.
          setFormError(promoted.message)
        }
        router.replace('/dashboard/onboarding')
        router.refresh()
        return
      }

      const landing = await landingPath(next)
      router.replace(landing.ok ? landing.path : '/home')
      router.refresh()
    } catch {
      setFormError('err.network')
      setPending(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError ? (
        <p
          role="alert"
          className="t-body flex items-start gap-2.5 rounded-[var(--radius-card)] border border-signal/30 bg-signal-soft px-3.5 py-3 text-signal-ink"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{t(formError)}</span>
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-2" disabled={pending}>
        <legend id="signup-role-label" className="t-meta pb-2 font-semibold text-ink">
          {t('profile.role')}
        </legend>
        {/*
         * Stacked rather than side by side. Two cards in a 30rem form column
         * gave each label about 120px, which wrapped "I am looking for a chair"
         * onto three lines — a choice this important should not be the most
         * cramped thing on the screen.
         */}
        <div role="radiogroup" aria-labelledby="signup-role-label" className="grid gap-2">
          <RoleCard
            selected={role === 'customer'}
            label={t('auth.asCustomer')}
            icon={<Scissors className="size-4" aria-hidden="true" />}
            onSelect={() => setRole('customer')}
          />
          <RoleCard
            selected={role === 'owner'}
            label={t('auth.asOwner')}
            icon={<Store className="size-4" aria-hidden="true" />}
            onSelect={() => setRole('owner')}
          />
        </div>
      </fieldset>

      {/* Each field error is BOTH `aria-describedby` on its input and a
          `role="alert"` region. A failed submit moves no focus, so without the
          alert role nothing is announced and the form looks unchanged to a
          screen-reader user. */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-name">{t('auth.name')}</Label>
        <Input
          id="signup-name"
          name="name"
          autoComplete="name"
          required
          disabled={pending}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={fields.name ? true : undefined}
          aria-describedby={fields.name ? 'signup-name-error' : undefined}
        />
        {fields.name ? (
          <p id="signup-name-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.name)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-email">{t('auth.email')}</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={pending}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={fields.email ? true : undefined}
          aria-describedby={fields.email ? 'signup-email-error' : undefined}
        />
        {fields.email ? (
          <p id="signup-email-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.email)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-phone">{t('auth.phone')}</Label>
        <Input
          id="signup-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01712345678"
          disabled={pending}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={fields.phone ? true : undefined}
          aria-describedby={fields.phone ? 'signup-phone-error' : 'signup-phone-hint'}
        />
        {fields.phone ? (
          <p id="signup-phone-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.phone)}
          </p>
        ) : (
          <p id="signup-phone-hint" className="t-meta text-slate">
            {t('auth.phoneHint')}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-password">{t('auth.password')}</Label>
        <Input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          disabled={pending}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={fields.password ? true : undefined}
          aria-describedby={fields.password ? 'signup-password-error' : 'signup-password-hint'}
        />
        {fields.password ? (
          <p id="signup-password-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.password)}
          </p>
        ) : (
          <p id="signup-password-hint" className="t-meta text-slate">
            {t('auth.passwordHint')}
          </p>
        )}
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={pending}
        aria-busy={pending}
        className="mt-1 w-full"
      >
        {role === 'owner' ? t('auth.signupOwner') : t('auth.signup')}
      </Button>
    </form>
  )
}

/** A radio in card clothing — `aria-checked` keeps it a radio for a screen reader. */
function RoleCard({
  selected,
  label,
  icon,
  onSelect,
}: {
  selected: boolean
  label: string
  icon: ReactNode
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex min-h-[64px] items-center gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-left transition-[background-color,border-color,box-shadow,transform] duration-[var(--duration-fast)] ease-[var(--ease-out-quint)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-enamel focus-visible:outline-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100',
        selected
          ? 'border-enamel bg-enamel text-chalk shadow-[var(--shadow-lift)]'
          : 'border-line bg-chalk text-ink shadow-[var(--shadow-xs)] hover:border-slate-soft hover:bg-mirror',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-field)]',
          selected ? 'bg-chalk/20 text-chalk' : 'bg-mirror-deep text-slate',
        )}
      >
        {icon}
      </span>
      <span className="t-body flex-1 font-medium">{label}</span>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border',
          selected ? 'border-chalk' : 'border-slate-soft',
        )}
      >
        {selected ? (
          <span className="size-2.5 rounded-[var(--radius-pill)] bg-chalk" />
        ) : null}
      </span>
    </button>
  )
}

export default SignupForm
