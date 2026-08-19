import { redirect } from 'next/navigation'
import { OwnerSidebar, OwnerTabBar } from '@/components/nav/OwnerNav'
import { getMySalon, requireUser } from '@/lib/auth/guards'

/**
 * The dashboard shell — two shapes, one tree.
 *
 *   below `lg`  · a single column with the floating tab bar at the bottom
 *   `lg` and up · a persistent left sidebar beside a scrolling content column
 *
 * An owner dashboard lives on a wall tablet and a laptop as much as on a phone,
 * and the shell used to have no desktop structure at all: a tab bar and a
 * centred column, which on a 27" screen is a phone screenshot with margins.
 *
 * ⚠ `min-h-dvh`, not `min-h-full`. `min-height: 100%` inside a chain of
 * `min-height`-only ancestors resolves to `auto`, so the today board's dark
 * ground stopped where its content stopped and left a strip of the light page
 * ground under it on any short day. A dynamic viewport unit has no such chain.
 *
 * `/dashboard/onboarding` renders inside this too but without any nav, because
 * an owner with no salon has nowhere to navigate to yet.
 */
export default async function OwnerLayout({ children }: LayoutProps<'/'>) {
  const user = await requireUser()

  // A customer who guessed the URL gets sent to their own home, not a 403 page.
  if (user.role === 'customer') redirect('/home')

  const salon = await getMySalon()

  if (!salon) {
    return <div className="flex min-h-dvh flex-1 flex-col">{children}</div>
  }

  return (
    <div className="flex min-h-dvh flex-1 flex-col lg:flex-row">
      <OwnerSidebar
        salonId={salon.id}
        salonName={salon.name}
        salonSlug={salon.slug}
        isOpenNow={salon.isOpenNow}
      />

      {/* `min-w-0` so a wide table or day grid inside scrolls itself instead of
          stretching the flex row and pushing the sidebar off screen. */}
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <main className="flex flex-1 flex-col">{children}</main>
        <OwnerTabBar />
      </div>
    </div>
  )
}
