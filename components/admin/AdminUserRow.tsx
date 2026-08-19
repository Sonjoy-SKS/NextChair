'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import {
  LogOut,
  MoreHorizontal,
  ShieldCheck,
  Store,
  User as UserIcon,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { StatChip } from '@/components/common/StatChip'
import { LiftCard, StaggerItem } from '@/components/motion'
import { ROLE_LABEL_KEY } from './statusLabels'
import { setUserRole, signOutUserEverywhere } from '@/lib/actions/admin'
import type { AssignableRole } from '@/lib/validation/admin'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import type { Role } from '@/lib/db/schema'
import { cn } from '@/lib/utils'

/**
 * One person, and the two levers an admin actually has over them.
 *
 * ⚠ SECURITY — the interesting part of this file is what it does NOT render:
 *
 *   · no menu on your own row      — `isSelf` comes from the SESSION user, read
 *     on the server and passed down; demoting or signing out the last admin is
 *     one mis-click from locking everybody out of the panel
 *   · no menu on an admin's row    — admins are made and unmade in the database
 *   · no "make admin" item anywhere — `ASSIGNABLE_ROLES` is customer | owner and
 *     the action re-checks it, so there is no browser path to privilege
 *
 * None of that is the security boundary. `setUserRole` and
 * `signOutUserEverywhere` each re-derive the acting admin from the session and
 * re-apply all four rules server-side; this only keeps the screen honest about
 * what will work.
 *
 * `RoleTag` and `UserActions` are exported because the desktop table renders
 * the same two things in its own cells. There is exactly one implementation of
 * "what may this admin do to this person", and both shapes call it.
 */

export type AdminUser = {
  id: string
  name: string
  email: string
  phone: string | null
  role: Role
  salonCount: number
  /** Already formatted on the server — no timezone code in the client bundle. */
  joinedLabel: string
}

const ROLE_TONE: Record<Role, { className: string; Icon: typeof UserIcon }> = {
  customer: { className: 'border-line bg-mirror text-slate', Icon: UserIcon },
  owner: { className: 'border-enamel/30 bg-enamel-soft text-enamel-ink', Icon: Store },
  admin: { className: 'border-amber/40 bg-amber-soft text-amber-ink', Icon: ShieldCheck },
}

/** The role, as fill + word + shape — never colour alone (design-system v2 §0.3). */
export function RoleTag({ role, className }: { role: Role; className?: string }) {
  const t = useT()
  const tone = ROLE_TONE[role]
  const Icon = tone.Icon

  return (
    <span
      className={cn(
        't-meta inline-flex w-fit shrink-0 items-center gap-1.5 rounded-pill border px-2.5 py-1',
        tone.className,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(ROLE_LABEL_KEY[role])}
    </span>
  )
}

/**
 * `nextRole` is `AssignableRole`, not `Role`. There is no way to spell "make
 * admin" here even by accident — the type system says so, the schema says so,
 * and `setUserRole` says so a third time on the server.
 */
type PendingDialog =
  | { kind: 'role'; nextRole: AssignableRole; titleKey: MessageKey; bodyKey: MessageKey }
  | { kind: 'signout' }

/** The overflow menu and its confirms. Renders nothing at all on a locked row. */
export function UserActions({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const t = useT()
  const [dialog, setDialog] = useState<PendingDialog | null>(null)
  const [pending, startTransition] = useTransition()

  // Admin rows and your own row carry no actions — see the header comment.
  const manageable = !isSelf && user.role !== 'admin'

  const roleMove: PendingDialog | null =
    user.role === 'owner'
      ? {
          kind: 'role',
          nextRole: 'customer',
          titleKey: 'admin.makeCustomerTitle',
          bodyKey: 'admin.makeCustomerBody',
        }
      : user.role === 'customer'
        ? {
            kind: 'role',
            nextRole: 'owner',
            titleKey: 'admin.makeOwnerTitle',
            bodyKey: 'admin.makeOwnerBody',
          }
        : null

  const roleMoveLabelKey: MessageKey =
    user.role === 'owner' ? 'admin.makeCustomer' : 'admin.makeOwner'

  function confirm() {
    if (!dialog || pending) return

    startTransition(async () => {
      if (dialog.kind === 'role') {
        const result = await setUserRole({ userId: user.id, role: dialog.nextRole })
        if (!result.ok) {
          toast.error(t(result.message))
          return
        }
        setDialog(null)
        toast.success(t('admin.roleChanged'))
        return
      }

      const result = await signOutUserEverywhere({ userId: user.id })
      if (!result.ok) {
        toast.error(t(result.message))
        return
      }
      setDialog(null)
      toast.success(t(result.count > 0 ? 'admin.signedOut' : 'admin.noSessions'))
    })
  }

  if (!manageable) return null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              disabled={pending}
              aria-label={t('admin.manageUser', { name: user.name })}
            />
          }
        >
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end">
          {roleMove ? (
            <DropdownMenuItem onClick={() => setDialog(roleMove)}>
              {user.role === 'owner' ? <UserIcon aria-hidden /> : <Store aria-hidden />}
              {t(roleMoveLabelKey)}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog({ kind: 'signout' })}
          >
            <LogOut aria-hidden />
            {t('admin.signOut')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={dialog !== null}
        onOpenChange={(next) => {
          if (!next) setDialog(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog?.kind === 'role' ? t(dialog.titleKey) : t('admin.signOutTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {user.name} —{' '}
              {dialog?.kind === 'role' ? t(dialog.bodyKey) : t('admin.signOutBody')}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel size="lg" disabled={pending}>
              {t('action.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={dialog?.kind === 'signout' ? 'destructive' : 'primary'}
              size="lg"
              disabled={pending}
              onClick={confirm}
            >
              {dialog?.kind === 'role' ? t(roleMoveLabelKey) : t('admin.signOut')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/* ── the touch card, below xl ───────────────────────────────────────────── */

export function AdminUserRow({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const t = useT()

  return (
    <StaggerItem as="li">
      <LiftCard>
        <div className="bento flex min-h-16 flex-col gap-3 p-4 sm:grid sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_auto_auto] sm:items-center sm:gap-4">
          {/* ── who ─────────────────────────────────────────────────────── */}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="t-h2 text-ink flex flex-wrap items-center gap-2 break-words">
              {user.name}
              {isSelf ? (
                <span className="t-print border-line bg-mirror text-slate rounded-pill border px-2 py-0.5">
                  {t('admin.you')}
                </span>
              ) : null}
            </p>
            <p className="t-meta text-slate break-all">{user.email}</p>
          </div>

          {/* ── reachability + tenure ───────────────────────────────────── */}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="t-meta text-ink truncate">{user.phone ?? t('admin.noPhone')}</p>
            <p className="t-meta text-slate truncate">
              {t('admin.joined', { date: user.joinedLabel })}
            </p>
          </div>

          {/* ── what they hold ──────────────────────────────────────────── */}
          <div className="flex items-center gap-4">
            <StatChip label={t('admin.userSalons')} value={user.salonCount} />
          </div>

          {/* ── role + actions ──────────────────────────────────────────── */}
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <RoleTag role={user.role} />
            <UserActions user={user} isSelf={isSelf} />
          </div>
        </div>
      </LiftCard>
    </StaggerItem>
  )
}

export default AdminUserRow
