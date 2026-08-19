import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { and, asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { salons, services } from '@/lib/db/schema'
import { BookingFlow } from '@/components/booking/BookingFlow'
import { getSessionUser } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'
import { localDateFor } from '@/lib/utils/time'

/**
 * `/salon/[slug]/book` (design-system §5.3).
 *
 * The server hands the flow three things it must not be allowed to invent: the
 * salon's real settings, the real service list with real prices, and today's
 * date IN THE SALON'S TIMEZONE. Everything the customer picks is re-checked in
 * `createBooking` anyway — this is convenience, not trust.
 */

type Params = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ services?: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('book.title') }
}

export default async function BookPage({ params, searchParams }: Params) {
  const [{ slug }, query, sessionUser] = await Promise.all([
    params,
    searchParams,
    getSessionUser(),
  ])

  const [salon] = await db
    .select({
      id: salons.id,
      slug: salons.slug,
      name: salons.name,
      timezone: salons.timezone,
      bufferMin: salons.bufferMin,
      minLeadMin: salons.minLeadMin,
      acceptsWalkins: salons.acceptsWalkins,
      status: salons.status,
    })
    .from(salons)
    .where(eq(salons.slug, slug))
    .limit(1)

  if (!salon || salon.status !== 'active') notFound()

  const menu = await db
    .select({
      id: services.id,
      name: services.name,
      nameBn: services.nameBn,
      description: services.description,
      durationMin: services.durationMin,
      priceMinor: services.priceMinor,
    })
    .from(services)
    .where(and(eq(services.salonId, salon.id), eq(services.isActive, true)))
    .orderBy(asc(services.sortOrder), asc(services.name))

  // `?services=` is a convenience carried over from the salon page, so anything
  // that is not currently on the menu is dropped rather than trusted.
  const requested = (query.services ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  const initialServiceIds = requested.filter((id) => menu.some((service) => service.id === id))

  return (
    <BookingFlow
      salon={{
        id: salon.id,
        slug: salon.slug,
        name: salon.name,
        timezone: salon.timezone,
        bufferMin: salon.bufferMin,
        minLeadMin: salon.minLeadMin,
        acceptsWalkins: salon.acceptsWalkins,
      }}
      services={menu}
      initialServiceIds={initialServiceIds}
      todayLocalDate={localDateFor(new Date(), salon.timezone)}
      isLoggedIn={sessionUser !== null}
    />
  )
}
