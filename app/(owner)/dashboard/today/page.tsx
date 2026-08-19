import type { Metadata } from 'next'
import { TodayBoard } from '@/components/owner/TodayBoard'
import { requireMySalon } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'
import { loadBoard } from '@/lib/owner/board'

/**
 * THE board (design-system §5.5).
 *
 * The first paint is server-rendered with real data so the owner never opens
 * the app to a spinner — the client then keeps it alive on a 10 s poll. Live
 * data is never cached: `force-dynamic`, or an owner would reopen the tab and
 * be shown the queue from an hour ago.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('owner.today') }
}

export default async function TodayPage() {
  // An owner with no salon yet is sent to onboarding rather than a 404.
  const { salon } = await requireMySalon()

  // `now` is passed in, never read inside the loader — and loadBoard runs the
  // lazy housekeeping rules before it reads anything (blueprint §6.7).
  const board = await loadBoard(salon, new Date())

  return <TodayBoard initial={board} />
}
