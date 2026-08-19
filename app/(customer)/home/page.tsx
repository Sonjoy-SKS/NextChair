import type { Metadata } from 'next'
import { WaitBoard } from '@/components/salon/WaitBoard'
import { requireUser } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'

/**
 * /home — the customer's default screen and the one the product is judged on.
 *
 * The page itself is a Server Component that renders almost nothing: the board
 * has to read the browser's geolocation and re-read every 20 s, so the data
 * lives client-side behind `useNearby` (blueprint §3). What the server does own
 * is the title.
 *
 * On a phone the title is visually silent — the ASCII in design-system §5.1 goes
 * straight from the app header to the location line, so a visible <h1> would be
 * a second thing shouting on a screen that allows one. From `lg` there is no app
 * header (the sidebar carries the brand instead) and the lane is wide enough
 * that the board needs a name at the top of it, so the SAME <h1> becomes
 * visible. One heading in the document either way, never two saying the same
 * thing — and it lives here rather than inside `WaitBoard`, so the skeleton and
 * the location gate are titled too.
 */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('home.title'),
    description: t('app.description'),
  }
}

export default async function HomePage() {
  // The shell around this page is deliberately public, because `/salon/[slug]`
  // shares it and has to be indexable. So the guard belongs here, on the screen
  // that actually needs one — which is also what CLAUDE.md rule 10 asks for:
  // `middleware.ts` is a convenience, not a security boundary.
  await requireUser()
  const t = await getT()

  return (
    <>
      <div className="lg:pt-8">
        <h1 className="t-display text-ink sr-only lg:not-sr-only">{t('home.title')}</h1>
        <p className="t-meta text-slate hidden lg:block lg:pt-1">{t('cust.boardLead')}</p>
      </div>
      <WaitBoard />
    </>
  )
}
