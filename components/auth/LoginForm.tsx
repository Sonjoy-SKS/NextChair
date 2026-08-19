'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '@/lib/auth/client'
import { landingPath } from '@/lib/actions/auth'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { fieldErrors, loginSchema, mapAuthError } from '@/lib/validation/auth'

/**
 * Better Auth sets the session cookie from its own route handler, so the form
 * talks to `authClient` directly rather than through a Server Action — a Server
 * Action would have to copy that cookie across by hand for no gain.
 *
 * Where the user goes next is NOT decided here. `landingPath()` reads the role
 * off the session on the server, because a role the browser is holding is a
 * value, not a fact (CLAUDE.md rule 11).
 */
export function LoginForm({ next }: { next?: string }) {
  const t = useT()
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<MessageKey | null>(null)
  const [fields, setFields] = useState<Record<string, MessageKey>>({})

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    setFormError(null)
    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      setFields(fieldErrors(parsed.error))
      return
    }
    setFields({})
    setPending(true)

    try {
      const result = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      })

      if (result.error) {
        setFormError(mapAuthError(result.error))
        setPending(false)
        return
      }

      const landing = await landingPath(next)
      // A failed lookup still leaves a logged-in user, so send them somewhere
      // real rather than stranding them on the form.
      router.replace(landing.ok ? landing.path : '/home')
      router.refresh()
    } catch {
      // Never reached the server at all — a dead connection, not a rejected login.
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

      {/* Each field error is BOTH `aria-describedby` on its input and a
          `role="alert"` region. A failed submit moves no focus, so without the
          alert role nothing at all is announced and the form just sits there
          looking unchanged to a screen-reader user. */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-email">{t('auth.email')}</Label>
        <Input
          id="login-email"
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
          aria-describedby={fields.email ? 'login-email-error' : undefined}
        />
        {fields.email ? (
          <p id="login-email-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.email)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-password">{t('auth.password')}</Label>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={pending}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={fields.password ? true : undefined}
          aria-describedby={fields.password ? 'login-password-error' : undefined}
        />
        {fields.password ? (
          <p id="login-password-error" role="alert" className="t-meta font-medium text-signal-ink">
            {t(fields.password)}
          </p>
        ) : null}
      </div>

      {/* The label never changes to "Loading…": the verb has to survive the
          whole flow (design-system §7.3). Disabled + aria-busy is the state. */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={pending}
        aria-busy={pending}
        className="mt-1 w-full"
      >
        {t('auth.login')}
      </Button>
    </form>
  )
}

export default LoginForm
