'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'
import { homePathForRole, requireUserAction } from '@/lib/auth/guards'
import type { Role } from '@/lib/db/schema'
import { LOCALE_COOKIE, type Locale } from '@/lib/i18n'
import { localeSchema } from '@/lib/validation/auth'
import { fail, ok, toActionError, type ActionResult } from '@/lib/utils/errors'

/**
 * Better Auth owns the credential work itself, through its own route handler at
 * `app/api/auth/[...all]/route.ts` — so the login and signup FORMS call
 * `authClient.signIn.email` / `authClient.signUp.email` from the browser and the
 * session cookie is set by that response. Wrapping it in a Server Action would
 * mean copying the cookie by hand for no gain.
 *
 * What genuinely belongs on the server is here: the language cookie, and the
 * one privilege change in the app.
 */

/**
 * Where this session belongs after logging in.
 *
 * The forms cannot work this out themselves: `homePathForRole` lives in
 * `lib/auth/guards.ts`, which is `server-only`, and a role read from the sign-in
 * response is a value the browser is holding — fine for rendering, not for
 * deciding. So the answer is computed here, from the session.
 *
 * `next` is honoured only when it is a path on this site. `//evil.example` is a
 * protocol-relative URL that a browser treats as another origin, which is how a
 * login page becomes an open redirect.
 */
export async function landingPath(next?: unknown): Promise<ActionResult<{ path: string }>> {
  try {
    const sessionUser = await requireUserAction()
    const safeNext =
      typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : null
    const role: Role =
      sessionUser.role === 'owner' || sessionUser.role === 'admin'
        ? sessionUser.role
        : 'customer'
    return ok({ path: safeNext ?? homePathForRole(role) })
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * `session.cookieCache` keeps a signed copy of the session in a cookie for five
 * minutes so most requests skip the database. That is exactly the wrong cache to
 * keep after a role change — the freshly promoted owner would keep arriving at
 * the customer's home until it expired. Dropping the cache cookie forces the next
 * `getSession` to read the row it just wrote. The session itself is untouched, so
 * the user stays logged in.
 */
async function dropSessionCookieCache(): Promise<void> {
  const store = await cookies()
  for (const name of ['better-auth.session_data', '__Secure-better-auth.session_data']) {
    if (store.has(name)) store.delete(name)
  }
}

/** The language toggle. One cookie, read by `lib/i18n/server.ts` on every render. */
export async function setLocale(input: unknown): Promise<ActionResult<{ locale: Locale }>> {
  const parsed = localeSchema.safeParse(input)
  if (!parsed.success) return fail('VALIDATION', 'err.validation')

  try {
    const store = await cookies()
    store.set(LOCALE_COOKIE, parsed.data, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      httpOnly: false,
    })
    revalidatePath('/', 'layout')
    return ok({ locale: parsed.data })
  } catch (error) {
    return toActionError(error)
  }
}

/**
 * Finishes a `?as=owner` signup.
 *
 * ⚠ SECURITY. The user id comes from the SESSION, never from the form — a
 * `userId` in a request body is a string somebody typed, not evidence of who
 * they are (CLAUDE.md rule 11). And the only promotion this function can make
 * is `customer → owner`: an admin cannot be created from the browser at all, at
 * any price, so a replayed request is worth nothing.
 *
 * Idempotent on purpose. The signup form calls it straight after `signUp.email`,
 * and a retry after a dropped connection must not fail.
 */
export async function promoteToOwner(): Promise<ActionResult<{ role: 'owner' }>> {
  try {
    const sessionUser = await requireUserAction()

    const [current] = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(eq(user.id, sessionUser.id))
      .limit(1)

    if (!current) return fail('NOT_FOUND', 'err.notFound')
    if (current.role === 'owner') return ok({ role: 'owner' as const })
    // An admin asking to become an owner would be a demotion, and a demotion
    // through a signup link is how an account gets locked out of the panel.
    if (current.role !== 'customer') return fail('FORBIDDEN', 'err.forbidden')

    await db
      .update(user)
      .set({ role: 'owner', updatedAt: new Date() })
      .where(eq(user.id, current.id))

    await dropSessionCookieCache()
    revalidatePath('/', 'layout')
    return ok({ role: 'owner' as const })
  } catch (error) {
    return toActionError(error)
  }
}
