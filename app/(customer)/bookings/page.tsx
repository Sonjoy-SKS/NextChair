import type { Metadata } from 'next'
import { desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointmentItems, appointments, salons } from '@/lib/db/schema'
import { BookingList, type BookingRow } from '@/components/booking/BookingList'
import { requireUser } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'

/**
 * `/bookings` — upcoming and past.
 *
 * "Upcoming" is defined by the STATUS MACHINE, not by the clock: a booking that
 * is still holding a chair belongs at the top even if its start time slipped
 * past, and a cancelled one belongs in the past the moment it is cancelled.
 */

const HISTORY_LIMIT = 40

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('bookings.title') }
}

export default async function BookingsPage() {
  const user = await requireUser()
  const t = await getT()
  // One clock decides whether the 60-minute cancel rule has passed, and it is
  // the server's — not a phone's.
  const now = new Date()

  const rows = await db
    .select({
      id: appointments.id,
      serial: appointments.serial,
      status: appointments.status,
      kind: appointments.kind,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      totalMinor: appointments.totalMinor,
      salonName: salons.name,
      timezone: salons.timezone,
    })
    .from(appointments)
    .innerJoin(salons, eq(salons.id, appointments.salonId))
    .where(eq(appointments.customerId, user.id))
    .orderBy(desc(appointments.startsAt))
    .limit(HISTORY_LIMIT)

  const itemRows =
    rows.length === 0
      ? []
      : await db
          .select({
            appointmentId: appointmentItems.appointmentId,
            name: appointmentItems.nameSnapshot,
          })
          .from(appointmentItems)
          .where(
            inArray(
              appointmentItems.appointmentId,
              rows.map((row) => row.id),
            ),
          )

  const namesByAppointment = new Map<string, string[]>()
  for (const item of itemRows) {
    const list = namesByAppointment.get(item.appointmentId) ?? []
    list.push(item.name)
    namesByAppointment.set(item.appointmentId, list)
  }

  const toRow = (row: (typeof rows)[number]): BookingRow => ({
    id: row.id,
    serial: row.serial,
    status: row.status,
    kind: row.kind,
    startsAt: row.startsAt.toISOString(),
    totalMinor: row.totalMinor,
    serviceNames: namesByAppointment.get(row.id) ?? [],
    salonName: row.salonName,
    timezone: row.timezone,
  })

  const holdsChair = (status: BookingRow['status']) =>
    status === 'pending' || status === 'confirmed' || status === 'in_progress'

  const upcoming = rows
    .filter((row) => holdsChair(row.status))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map(toRow)

  const past = rows.filter((row) => !holdsChair(row.status)).map(toRow)

  return (
    <div className="rise flex flex-col gap-4 pt-4 lg:gap-6 lg:pt-8">
      <div className="flex flex-col gap-1">
        <h1 className="t-h1 text-ink">{t('bookings.title')}</h1>
        <p className="t-meta text-slate">{t('bookings.lead')}</p>
      </div>
      <BookingList upcoming={upcoming} past={past} nowMs={now.getTime()} />
    </div>
  )
}
