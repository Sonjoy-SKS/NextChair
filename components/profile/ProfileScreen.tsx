'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ReviewPrompt } from '@/components/review/ReviewPrompt'
import { ActivityCard, type ProfileActivity } from './ActivityCard'
import { DangerZone } from './DangerZone'
import { DetailsForm } from './DetailsForm'
import { DeviceList, type ProfileSession } from './DeviceList'
import { PasswordCard } from './PasswordCard'
import { PreferencesCard } from './PreferencesCard'
import { ProfileHero, type ProfileGreeting } from './ProfileHero'
import { AdminBand, OwnerBand, type AdminContext, type OwnerContext } from './RoleBand'
import { type RecentVisit } from './RecentVisits'
import { ShortcutTiles } from './ShortcutTiles'
import { authClient } from '@/lib/auth/client'
import { useT } from '@/lib/i18n/client'
import type { Role } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * The account screen.
 *
 * ONE ROUTE, THREE ROLES, NO FORK. `/profile` is shared by customers, salon
 * owners and admins, and it stays shared: the only thing that branches is the
 * band under the greeting. That band is what makes the screen recognise who
 * opened it — an owner sees their shop by name with its board counted, an
 * admin sees their remit — while everything below it is the same account
 * screen for everybody.
 *
 * SHAPE
 *   390px   one column, in the order a person asks the questions: hello, who
 *           am I here, what have I done, what are my details — and only then
 *           the settings, the devices and the ways out.
 *   lg      the hello and the role band run full width; below them "You" on
 *           the left and "Settings" on the right. Stacked into one 1400px lane
 *           the form ends up with fields the width of a table and Log out
 *           lands two screens below the fold.
 *
 * Nothing here is a source of truth. Every mutation is a Server Action that
 * reads the user from the session; this component only decides what is on
 * screen and in what order (CLAUDE.md rule 11).
 */

export type ProfileUser = {
  name: string
  email: string
  phone: string | null
  role: Role
  /** Formatted on the server so the locale and numerals are already right. */
  memberSince: string
  /** Decided on the server from Asia/Dhaka, never from the reader's clock. */
  greeting: ProfileGreeting
}

export type PendingReview = {
  appointmentId: string
  salonName: string
}

export type ProfileScreenProps = {
  user: ProfileUser
  activity: ProfileActivity
  /** The last few finished visits, newest first. Empty for a new account. */
  recent: RecentVisit[]
  sessions: ProfileSession[]
  /** An email+password credential exists, so there is a password to change. */
  hasPassword: boolean
  ownsSalon: boolean
  hasLiveBooking: boolean
  /** The owner's own shop. `null` for an owner who has not set one up yet. */
  ownerSalon: OwnerContext | null
  /** What an admin looks after. `null` for every other role. */
  adminCounts: AdminContext | null
  /** The most recent finished visit with no review on it, if there is one. */
  pendingReview?: PendingReview | null
  className?: string
}

export function ProfileScreen({
  user,
  activity,
  recent,
  sessions,
  hasPassword,
  ownsSalon,
  hasLiveBooking,
  ownerSalon,
  adminCounts,
  pendingReview,
  className,
}: ProfileScreenProps) {
  const t = useT()
  const router = useRouter()
  const [leaving, startLeaving] = useTransition()

  function handleLogout() {
    if (leaving) return
    startLeaving(async () => {
      await authClient.signOut()
      toast.success(t('auth.loggedOut'))
      router.replace('/')
      router.refresh()
    })
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 xl:gap-8',
        className,
      )}
    >
      {/* ── hello ──────────────────────────────────────────────────────── */}
      <ProfileHero
        className="lg:col-span-2"
        name={user.name}
        role={user.role}
        greeting={user.greeting}
        memberSince={user.memberSince}
        visits={activity.completed}
        upcoming={activity.upcoming}
        salonName={ownerSalon?.salonName ?? null}
      />

      {/* ── the one thing that differs by role ─────────────────────────── */}
      {user.role === 'owner' ? (
        <OwnerBand className="lg:col-span-2" salon={ownerSalon} />
      ) : null}
      {user.role === 'admin' && adminCounts ? (
        <AdminBand className="lg:col-span-2" counts={adminCounts} />
      ) : null}

      {/* ── you ────────────────────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
        <h2 className="t-print text-slate hidden lg:block">{t('cust.profileYou')}</h2>

        {pendingReview ? (
          <div className="rise">
            <ReviewPrompt
              appointmentId={pendingReview.appointmentId}
              salonName={pendingReview.salonName}
            />
          </div>
        ) : null}

        <ActivityCard activity={activity} recent={recent} stagger="60ms" />

        <DetailsForm
          name={user.name}
          phone={user.phone}
          email={user.email}
          stagger="120ms"
        />
      </div>

      {/* ── settings ───────────────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
        <div className="hidden items-baseline gap-2 lg:flex">
          <h2 className="t-print text-slate shrink-0">{t('cust.profileSettings')}</h2>
          <p className="t-meta text-slate truncate">{t('profile.settingsLead')}</p>
        </div>

        <ShortcutTiles stagger="60ms" />

        <PreferencesCard stagger="120ms" />

        {/* Signing out is not a setting and not a danger — it is a door, so it
            gets its own row with the one fact people get wrong about it. */}
        <div
          className="bento rise flex min-h-14 flex-wrap items-center justify-between gap-3 p-5"
          style={{ '--stagger': '180ms' } as React.CSSProperties}
        >
          <p className="t-meta text-slate min-w-0 flex-1">{t('profile.logoutHint')}</p>
          <Button variant="secondary" disabled={leaving} onClick={handleLogout}>
            <LogOut aria-hidden="true" />
            {t('action.logout')}
          </Button>
        </div>

        {/* ── the quiet tier ─────────────────────────────────────────────
            Everything below this line is machinery: you open it deliberately
            or not at all. It is one visual step down — recessed wells instead
            of raised tiles, shut by default — so the top of the screen can be
            the loudest thing on it. */}
        <div
          className="rise border-line-soft flex flex-col gap-3 border-t pt-5"
          style={{ '--stagger': '240ms' } as React.CSSProperties}
        >
          {/* Stacked at 390px on purpose: inline, the lead truncates
              mid-sentence, and a half-sentence reads as a bug. */}
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
            <h2 className="t-print text-slate shrink-0">{t('profile.tierSecurity')}</h2>
            <p className="t-meta text-slate sm:truncate">{t('profile.tierSecurityLead')}</p>
          </div>

          <PasswordCard hasPassword={hasPassword} />

          <DeviceList sessions={sessions} />

          <DangerZone
            email={user.email}
            ownsSalon={ownsSalon}
            hasLiveBooking={hasLiveBooking}
          />
        </div>
      </div>
    </div>
  )
}

export default ProfileScreen
