'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Laptop, LogOut, MonitorSmartphone, Smartphone } from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { QuietSection } from './Section'
import { signOutDevice, signOutOtherDevices } from '@/lib/actions/profile'
import { useLocale } from '@/lib/i18n/client'
import type { Translator } from '@/lib/i18n'

/**
 * Every place this account is currently signed in, and a way to end any of them.
 *
 * ⚠ SHUT BY DEFAULT, AND THAT IS THE POINT. A session list is reference
 * material — you open it the one time you think "is somebody else in my
 * account?", which is rare, deliberate, and followed by a single action. As an
 * always-open card it ran past 380px on a phone for two devices and pushed the
 * danger zone under the fold. Collapsed it is one 56px row plus the emergency
 * lever, and the summary answers the question without opening anything:
 * "Signed in on 3 devices · Chrome on Windows, here".
 *
 * NOTHING WAS TAKEN AWAY. Per-device revoke, sign-out-everywhere-else and the
 * five-minute caveat are all still here; the sweep button sits OUTSIDE the
 * disclosure because it is what somebody who is worried actually wants, and
 * the caveat now also rides on the confirm dialog, where it matters most.
 *
 * Backed by real rows: `session` filtered to this user and to `expires_at` in
 * the future. Nothing is invented — an unrecognisable user agent prints
 * "Unknown device" rather than guessing a phone model.
 *
 * ⚠ TOKENS NEVER LEAVE THE SERVER. The page selects id, timestamps, IP and user
 * agent, and revoking takes a session ID which the action re-scopes to the
 * session user's own rows. A list that shipped `session.token` to the browser
 * would be a credential in the DOM.
 */

export type ProfileSession = {
  id: string
  isCurrent: boolean
  /** Proper nouns from the user agent, or null. Not translated. */
  browser: string | null
  platform: string | null
  /** True for Android / iOS. Picks the icon; nothing else depends on it. */
  isPhone: boolean
  ipAddress: string | null
  /**
   * Formatted on the server, in the reader's locale and numerals.
   *
   * The session's own creation time used to sit on a third line and no longer
   * does: "last used" and the address it was last used from are what answer
   * "was that me?", and a row that takes three lines to say it is a row nobody
   * reads. Both facts are still here, on one line.
   */
  lastSeen: string
}

export type DeviceListProps = {
  sessions: ProfileSession[]
  stagger?: string
}

export function DeviceList({ sessions, stagger }: DeviceListProps) {
  const { t, n } = useLocale()
  const router = useRouter()

  const [open, setOpen] = useState(false)
  const [sweeping, startSweeping] = useTransition()
  const [sweepOpen, setSweepOpen] = useState(false)

  const others = sessions.filter((item) => !item.isCurrent)
  const current = sessions.find((item) => item.isCurrent) ?? null

  function sweep() {
    if (sweeping) return
    startSweeping(async () => {
      const result = await signOutOtherDevices()
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }
      setSweepOpen(false)
      toast.success(
        result.count === 0
          ? t('profile.signedOutNone')
          : result.count === 1
            ? t('profile.signedOutOne')
            : t('profile.signedOutMany', { n: n(result.count) }),
      )
      router.refresh()
    })
  }

  /* Readable with the panel shut. One device needs no arithmetic; more than one
     gets the count and then which of them is the phone in your hand. */
  const summary =
    sessions.length <= 1
      ? t('profile.devicesOnlyThis')
      : [
          t('profile.devicesCountMany', { n: n(sessions.length) }),
          current ? t('profile.devicesHere', { device: deviceLabel(current, t) }) : null,
        ]
          .filter(Boolean)
          .join(' · ')

  return (
    <QuietSection
      title={t('profile.devices')}
      summary={summary}
      icon={<MonitorSmartphone aria-hidden="true" />}
      open={open}
      onOpenChange={setOpen}
      stagger={stagger}
      persistentAction={
        others.length === 0 ? undefined : (
          <AlertDialog open={sweepOpen} onOpenChange={setSweepOpen}>
            <AlertDialogTrigger
              render={
                <Button variant="secondary">
                  <LogOut aria-hidden="true" />
                  {t('profile.signOutOthers')}
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('profile.signOutOthersTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('profile.signOutOthersBody')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {/* The stale case, stated where it actually bites. */}
              <p className="t-meta text-slate">{t('profile.devicesCaveat')}</p>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={sweeping}>{t('action.cancel')}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" disabled={sweeping} onClick={sweep}>
                  {t('profile.signOutOthers')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )
      }
    >
      {/* ⚠ Capped and scrolled. Five devices must not be able to shove the
          danger zone off the page; 16rem is four rows, and every row carries
          its own focusable control so a keyboard reaches the rest by tabbing. */}
      <ul className="-mx-1 max-h-64 overflow-y-auto overscroll-contain px-1">
        {sessions.map((item) => (
          <DeviceRow key={item.id} session={item} />
        ))}
      </ul>

      <p className="t-meta text-slate border-line-soft mt-3 border-t pt-3">
        {t('profile.devicesCaveat')}
      </p>
    </QuietSection>
  )
}

/** `Chrome on Windows`, or the one half that parsed, or an honest shrug. */
function deviceLabel(session: ProfileSession, t: Translator): string {
  if (session.browser && session.platform) {
    return t('profile.deviceOn', {
      browser: session.browser,
      platform: session.platform,
    })
  }
  return session.browser ?? session.platform ?? t('profile.deviceUnknown')
}

/**
 * One row, two lines, 56px.
 *
 * The current device is marked with the same small pill it always had, in the
 * slot where every other row keeps its Sign out button — so the marker costs
 * no extra height and the row it is on is visibly the one you cannot revoke.
 */
function DeviceRow({ session }: { session: ProfileSession }) {
  const { t } = useLocale()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startPending] = useTransition()

  const label = deviceLabel(session, t)

  const meta = session.ipAddress
    ? t('profile.deviceSeenIp', { when: session.lastSeen, ip: session.ipAddress })
    : t('profile.deviceSeen', { when: session.lastSeen })

  function revoke() {
    if (pending) return
    startPending(async () => {
      const result = await signOutDevice({ sessionId: session.id })
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }
      setOpen(false)
      toast.success(t('profile.deviceRevoked'))
      router.refresh()
    })
  }

  return (
    <li className="border-line-soft flex min-h-14 items-center gap-3 border-t py-2 first:border-t-0">
      <span
        aria-hidden="true"
        className={
          session.isCurrent
            ? 'bg-enamel-soft text-enamel-ink grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4'
            : 'bg-chalk text-slate border-line-soft grid size-8 shrink-0 place-items-center rounded-full border [&_svg]:size-4'
        }
      >
        {session.isPhone ? <Smartphone /> : <Laptop />}
      </span>

      <span className="min-w-0 flex-1">
        <span className="t-body text-ink block truncate font-medium">{label}</span>
        <span className="t-meta text-slate block truncate">{meta}</span>
      </span>

      {session.isCurrent ? (
        /* Fill + text, never colour alone (v2 §0.3). */
        <span className="t-print rounded-pill bg-enamel-soft text-enamel-ink shrink-0 px-2 py-1">
          {t('profile.thisDevice')}
        </span>
      ) : (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" className="text-slate shrink-0">
                {t('profile.signOutDevice')}
              </Button>
            }
          />
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogTitle>{t('profile.signOutDeviceTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('profile.signOutDeviceBody', { device: label })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>{t('action.cancel')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled={pending} onClick={revoke}>
                {t('profile.signOutDevice')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  )
}

export default DeviceList
