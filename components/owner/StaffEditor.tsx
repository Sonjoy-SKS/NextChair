'use client'

import { Plus, Users } from 'lucide-react'
import { useState, useTransition, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createStaff, renameStaff, setStaffActive } from '@/lib/actions/staff'
import { ChairAvatar } from './ChairAvatar'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * A chair is a person who can serve one customer at a time. Add, rename,
 * remove — nothing else lives on this screen.
 *
 * ⚠ "Remove" is `isActive = false`. Appointments reference the chair with
 * `onDelete: 'restrict'`, and a removed chair still has to answer for last
 * Tuesday's bookings. A chair with work today refuses to be removed and says
 * so (`staff.hasWork`).
 */

export type StaffRow = {
  id: string
  name: string
  isActive: boolean
  avatarUrl: string | null
}

/**
 * ⚠ Entrances use the CSS `.rise` helper, not `<Stagger>`. The JS
 * primitive renders `opacity: 0` into the server HTML, so the list stayed
 * invisible until a bundle had downloaded and hydrated — on the mid-range
 * Android this product targets that is seconds of blank screen. Design-system
 * v2 §5: motion must never gate content; prefer `.rise` on server-rendered
 * markup. `globals.css` still kills it under `prefers-reduced-motion`.
 */
const STAGGER_STEP_MS = 60

/** Beyond this the stagger's last row arrives late enough to read as a fault. */
const STAGGER_CAP = 8

export function StaffEditor({ salonId, staff }: { salonId: string; staff: StaffRow[] }) {
  const t = useT()
  const [adding, setAdding] = useState(false)

  const active = staff.filter((row) => row.isActive)
  const removed = staff.filter((row) => !row.isActive)

  return (
    <div className="flex flex-col gap-4">
      <p className="t-body text-slate">{t('staff.body')}</p>

      {active.length === 0 && !adding ? (
        <div className="bento">
          <EmptyState
            icon={<Users className="size-5" aria-hidden />}
            title={t('staff.empty')}
            action={
              <Button type="button" size="lg" onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                {t('staff.add')}
              </Button>
            }
          />
        </div>
      ) : (
        // Chair cards are short and there are rarely more than eight, so on a
        // laptop they read far better two-up than as one tall ribbon down the
        // left edge of a 1400px screen.
        <ul className="grid gap-3 lg:grid-cols-2">
          {active.map((chair, index) => (
            <li
              key={chair.id}
              className="rise min-w-0"
              style={
                {
                  '--stagger': `${Math.min(index, STAGGER_CAP) * STAGGER_STEP_MS}ms`,
                } as CSSProperties
              }
            >
              <ChairCard salonId={salonId} chair={chair} position={index + 1} />
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <NewChairCard
          salonId={salonId}
          onDone={() => setAdding(false)}
          onCancel={() => setAdding(false)}
        />
      ) : active.length > 0 ? (
        <Button type="button" variant="secondary" size="lg" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t('staff.add')}
        </Button>
      ) : null}

      {removed.length > 0 ? (
        <details className="bento">
          <summary className="t-h2 flex min-h-14 cursor-pointer list-none items-center px-4">
            {t('staff.hidden', { n: removed.length })}
          </summary>
          <ul className="border-line border-t px-4 py-2">
            {removed.map((chair) => (
              <li
                key={chair.id}
                className="border-line flex min-h-14 flex-wrap items-center gap-2 border-b py-2 last:border-b-0"
              >
                <span className="t-body min-w-0 flex-1 truncate">{chair.name}</span>
                <ToggleActiveButton
                  salonId={salonId}
                  staffId={chair.id}
                  isActive
                  label={t('staff.restore')}
                  successKey="staff.restored"
                  variant="secondary"
                />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

/* ── one chair ──────────────────────────────────────────────────────────── */

function ChairCard({
  salonId,
  chair,
  position,
}: {
  salonId: string
  chair: StaffRow
  position: number
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [name, setName] = useState(chair.name)
  const [error, setError] = useState<MessageKey | null>(null)

  const dirty = name.trim() !== chair.name

  function save() {
    startTransition(async () => {
      try {
        const result = await renameStaff({ salonId, staffId: chair.id, name })
        if (!result.ok) {
          setError(result.fields?.name ?? result.message)
          toast.error(t(result.message))
          return
        }
        setError(null)
        toast.success(t('staff.updated'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="bento flex h-full flex-col gap-3 p-4">
      {/* The chair's number is what the today board calls it, so it is shown
          here too — otherwise "Chair 2" on the board is a mystery on this one. */}
      <div className="flex items-center gap-3">
        <ChairAvatar name={chair.name} avatarUrl={chair.avatarUrl} size={44} />
        <span className="t-print text-slate flex items-center gap-2">
          <span className="bg-enamel-soft text-enamel-ink t-num rounded-pill px-2 py-0.5 text-xs">
            {position}
          </span>
          {t('ticket.chair', { n: position })}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <Input
          className="h-14"
          value={name}
          disabled={pending}
          aria-label={t('staff.name')}
          aria-invalid={error ? true : undefined}
          placeholder={t('staff.namePlaceholder')}
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
        />
        {error ? <p className="t-meta text-signal">{t(error)}</p> : null}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {dirty ? (
          <Button type="button" size="lg" onClick={save} disabled={pending}>
            {t('action.save')}
          </Button>
        ) : null}
        <ToggleActiveButton
          salonId={salonId}
          staffId={chair.id}
          isActive={false}
          label={t('staff.remove')}
          successKey="staff.removed"
          variant="ghost"
          className="text-signal ml-auto px-4"
        />
      </div>
    </div>
  )
}

/* ── the new chair ──────────────────────────────────────────────────────── */

function NewChairCard({
  salonId,
  onDone,
  onCancel,
}: {
  salonId: string
  onDone: () => void
  onCancel: () => void
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()
  const [name, setName] = useState('')
  const [error, setError] = useState<MessageKey | null>(null)

  function save() {
    startTransition(async () => {
      try {
        const result = await createStaff({ salonId, name })
        if (!result.ok) {
          setError(result.fields?.name ?? result.message)
          toast.error(t(result.message))
          return
        }
        setError(null)
        toast.success(t('staff.added'))
        onDone()
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <div className="bento flex flex-col gap-3 p-4">
      <Input
        className="h-14"
        value={name}
        autoFocus
        disabled={pending}
        aria-label={t('staff.name')}
        aria-invalid={error ? true : undefined}
        placeholder={t('staff.namePlaceholder')}
        onChange={(event) => {
          setName(event.target.value)
          setError(null)
        }}
      />
      {error ? <p className="t-meta text-signal">{t(error)}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="lg" onClick={save} disabled={pending}>
          {t('action.add')}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onCancel} disabled={pending}>
          {t('action.cancel')}
        </Button>
      </div>
    </div>
  )
}

/* ── remove / bring back ────────────────────────────────────────────────── */

function ToggleActiveButton({
  salonId,
  staffId,
  isActive,
  label,
  successKey,
  variant,
  className,
}: {
  salonId: string
  staffId: string
  isActive: boolean
  label: string
  successKey: MessageKey
  variant: 'ghost' | 'secondary'
  className?: string
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  return (
    // Always 56px. The "Bring back" button in the removed-chairs list used to be
    // `size="sm"` — 40px — on a screen whose whole tap-target floor is 56.
    <Button
      type="button"
      variant={variant}
      size="lg"
      className={cn('shrink-0', className)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const result = await setStaffActive({ salonId, staffId, isActive })
            if (!result.ok) {
              // `staff.hasWork` says what happened and what to do about it.
              toast.error(t(result.message))
              return
            }
            toast.success(t(successKey))
          } catch {
            toast.error(t('err.network'))
          }
        })
      }
    >
      {label}
    </Button>
  )
}

export default StaffEditor
