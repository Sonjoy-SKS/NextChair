import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { auth, type AuthUser } from './auth'
import { db } from '@/lib/db'
import { salons, type Role, type Salon } from '@/lib/db/schema'
import { AuthzError } from '@/lib/utils/errors'

/**
 * middleware.ts is a convenience — it keeps logged-out users off the dashboard
 * cheaply. It is NOT a security boundary. Real authorisation is per-action and
 * server-side, and it starts here.
 */

/** Deduped per request, so a page and its actions do not re-read the session. */
export const getSessionUser = cache(async (): Promise<AuthUser | null> => {
  const result = await auth.api.getSession({ headers: await headers() })
  return result?.user ?? null
})

/** For pages: no session means go and log in. */
export async function requireUser(): Promise<AuthUser> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return user
}

/**
 * For Server Actions: throws instead of redirecting, because an action returns a
 * result the form can render, and a redirect mid-action loses the user's input.
 */
export async function requireUserAction(): Promise<AuthUser> {
  const user = await getSessionUser()
  if (!user) throw new AuthzError('UNAUTHORISED')
  return user
}

export async function requireRole(role: Role): Promise<AuthUser> {
  const user = await requireUserAction()
  if (user.role !== role && user.role !== 'admin') throw new AuthzError('FORBIDDEN')
  return user
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await requireUserAction()
  if (user.role !== 'admin') throw new AuthzError('FORBIDDEN')
  return user
}

/**
 * ⚠ Every owner Server Action begins with this. No exceptions.
 *
 * A `salonId` arriving from the client is just a string somebody typed — it is
 * never evidence of ownership. This re-reads the row and checks `ownerId`
 * against the SESSION user, so hand-editing the request body to another salon's
 * id returns 403 rather than editing that salon. This is the single most likely
 * place for a security hole in this app.
 */
export async function requireSalonOwner(salonId: string): Promise<Salon> {
  const user = await requireUserAction()

  const [salon] = await db
    .select()
    .from(salons)
    .where(
      user.role === 'admin'
        ? eq(salons.id, salonId)
        : and(eq(salons.id, salonId), eq(salons.ownerId, user.id)),
    )
    .limit(1)

  // Not found and not-yours are deliberately the same answer: probing for which
  // salon ids exist should not be possible.
  if (!salon) throw new AuthzError('FORBIDDEN')
  return salon
}

/** The owner's salon for the dashboard shell. One owner : many salons, UI shows one. */
export const getMySalon = cache(async (): Promise<Salon | null> => {
  const user = await getSessionUser()
  if (!user) return null
  const [salon] = await db
    .select()
    .from(salons)
    .where(eq(salons.ownerId, user.id))
    .orderBy(salons.createdAt)
    .limit(1)
  return salon ?? null
})

/** For owner pages: sends a salon-less owner to onboarding rather than a 404. */
export async function requireMySalon(): Promise<{ user: AuthUser; salon: Salon }> {
  const user = await requireUser()
  const salon = await getMySalon()
  if (!salon) redirect('/dashboard/onboarding')
  return { user, salon }
}

/** Where a user belongs after logging in. */
export function homePathForRole(role: Role): string {
  if (role === 'owner') return '/dashboard/today'
  if (role === 'admin') return '/admin/salons'
  return '/home'
}
