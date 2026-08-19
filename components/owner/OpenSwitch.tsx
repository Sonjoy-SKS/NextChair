'use client'

import { useOptimistic, useTransition } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import { setSalonOpen } from '@/lib/actions/salon'
import { useT } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * The master open/closed switch. Visible on every dashboard screen — on the
 * header below `lg`, pinned in the sidebar footer above it — because nothing the
 * customer sees is live without it.
 *
 * OPTIMISTIC WITH ROLLBACK. The switch flips the instant it is thumbed, then
 * the action runs. If the action fails — and on a shared shop phone on mobile
 * data it will — `useOptimistic` drops back to the server's value when the
 * transition ends, and a toast says so. An owner whose phone lost signal must
 * never be left believing the shop is open.
 *
 * ⚠ The track is disabled while the transition is in flight. Without it, three
 * impatient thumbs on a slow connection queued three writes and the switch
 * settled on whichever one the database happened to finish last — the one state
 * in the app where being wrong takes the whole salon off the customer board.
 *
 * ⚠ The today board reads `isOpenNow` from its own 10 s poll, not from this
 * component's prop, so `revalidatePath` alone left the board contradicting the
 * switch for up to ten seconds. Invalidating the board query closes that gap
 * from wherever the switch was thumbed, including the sidebar.
 *
 * The state is never colour alone (design-system §2): the word Open / Closed
 * sits next to the track.
 *
 * ⚠ `tone` exists because `enamel-ink` is brand-on-LIGHT and disappears against
 * the today board's ink ground. `enamel-lift` is the brand-on-dark token (v2
 * §1). The behaviour — optimistic, with rollback — is identical in both tones.
 */
export function OpenSwitch({
  salonId,
  isOpenNow,
  tone = 'light',
  className,
}: {
  salonId: string
  isOpenNow: boolean
  tone?: 'light' | 'dark'
  className?: string
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const [pending, startTransition] = useTransition()
  const [optimisticOpen, setOptimisticOpen] = useOptimistic(isOpenNow)

  function toggle(next: boolean) {
    startTransition(async () => {
      setOptimisticOpen(next)
      try {
        const result = await setSalonOpen({ salonId, isOpenNow: next })
        if (!result.ok) {
          // The optimistic value unwinds on its own when this transition ends,
          // which puts the switch back where it was.
          toast.error(t('owner.switchFailed'))
          return
        }
        // Prefix match — the board's key is ['owner-board', salonId].
        await queryClient.invalidateQueries({ queryKey: ['owner-board'] })
        toast.success(t(next ? 'owner.openedToast' : 'owner.closedToast'))
      } catch {
        toast.error(t('owner.switchFailed'))
      }
    })
  }

  const label = t(optimisticOpen ? 'owner.openSwitch' : 'owner.closedSwitch')

  return (
    <label
      className={cn(
        'flex min-h-14 items-center gap-2 select-none',
        pending && 'opacity-70',
        className,
      )}
    >
      <span
        className={cn(
          't-print shrink-0',
          optimisticOpen
            ? tone === 'dark'
              ? 'text-enamel-lift'
              : 'text-enamel-ink'
            : tone === 'dark'
              ? 'text-mirror'
              : 'text-slate',
        )}
      >
        {label}
      </span>
      <Switch
        checked={optimisticOpen}
        disabled={pending}
        onCheckedChange={toggle}
        aria-label={label}
      />
    </label>
  )
}

export default OpenSwitch
