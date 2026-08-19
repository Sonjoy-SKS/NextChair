'use client'

import { useId, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Collapse } from '@/components/motion'
import { cn } from '@/lib/utils'

/**
 * The two shapes every block on the account screen is built from.
 *
 * `Section` is a `.bento` tile — the default content surface in design-system
 * v2 §2 — with a heading, an optional one-line explanation and an optional
 * trailing control on the heading row. `SettingRow` is one line inside a tile:
 * a labelled thing you can change, with its control underneath on a phone and
 * beside it from `sm`.
 *
 * They exist so the eight blocks on this screen share one rhythm. A settings
 * page where each card invents its own padding reads as eight screens stapled
 * together, which is exactly what the old profile did with two.
 */

export type SectionProps = {
  title: string
  /** One line under the heading. Say what the section is FOR, not what it is. */
  lead?: string
  icon?: ReactNode
  /** Sits at the end of the heading row — a status pill, a small action. */
  action?: ReactNode
  children: ReactNode
  /** Entrance delay for `.rise`, e.g. `'120ms'`. */
  stagger?: string
  tone?: 'default' | 'danger'
  className?: string
}

export function Section({
  title,
  lead,
  icon,
  action,
  children,
  stagger,
  tone = 'default',
  className,
}: SectionProps) {
  return (
    <section
      className={cn(
        'bento rise flex flex-col',
        // `.bento` sets its border in CSS, so this utility is what overrides it.
        // Not `signal-soft`: as a hairline that tint is indistinguishable from
        // no border at all, and the whole point is that this tile looks different.
        tone === 'danger' && 'border-signal/30',
        className,
      )}
      style={stagger ? ({ '--stagger': stagger } as CSSProperties) : undefined}
    >
      <header className="flex items-start gap-3 px-5 pt-5 pb-4">
        {icon ? (
          <span
            aria-hidden="true"
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4',
              tone === 'danger'
                ? 'bg-signal-soft text-signal-ink'
                : 'bg-enamel-soft text-enamel-ink',
            )}
          >
            {icon}
          </span>
        ) : null}

        <div className="min-w-0 flex-1">
          <h2 className={cn('t-h2', tone === 'danger' ? 'text-signal-ink' : 'text-ink')}>
            {title}
          </h2>
          {lead ? <p className="t-meta text-slate pt-0.5">{lead}</p> : null}
        </div>

        {action ? <div className="shrink-0">{action}</div> : null}
      </header>

      <div className="flex-1 px-5 pb-5">{children}</div>
    </section>
  )
}

export type SettingRowProps = {
  label: string
  hint?: string
  icon?: ReactNode
  /** The thing you change. Full width on a phone, right-aligned from `sm`. */
  control?: ReactNode
  children?: ReactNode
  className?: string
}

/**
 * ⚠ `min-h-14` (56px), not 44: these rows carry a control, and a 44px row with
 * a 44px button in it has no breathing room at all. The quality floor is a
 * floor, not a target.
 */
export function SettingRow({
  label,
  hint,
  icon,
  control,
  children,
  className,
}: SettingRowProps) {
  return (
    <div
      className={cn(
        'border-line-soft flex min-h-14 flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span
            aria-hidden="true"
            className="text-slate grid size-5 shrink-0 place-items-center pt-0.5 [&_svg]:size-4"
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="t-body text-ink font-medium">{label}</p>
          {hint ? <p className="t-meta text-slate pt-0.5">{hint}</p> : null}
          {children}
        </div>
      </div>

      {control ? <div className="shrink-0 sm:text-right">{control}</div> : null}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   The quiet tier
   ═══════════════════════════════════════════════════════════════════════ */

export type QuietSectionProps = {
  title: string
  /** One line that answers the question WITHOUT opening the panel. */
  summary: string
  icon?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Stays visible whether the panel is open or shut — the emergency lever. */
  persistentAction?: ReactNode
  children: ReactNode
  stagger?: string
  tone?: 'default' | 'danger'
  /** `false` drops the disclosure entirely and renders the children inline. */
  collapsible?: boolean
  className?: string
}

/**
 * A block you rarely need, shaped like it.
 *
 * WHY THIS EXISTS. Password, signed-in devices and account deletion are
 * reference material: you open this screen to see your name and your serials,
 * not to audit sessions. As full `.bento` tiles they carried the same visual
 * weight as the things people actually came for, and the device list alone ran
 * past 380px on a phone — enough to push the danger zone off the fold.
 *
 * So this is a RECESSED WELL, not a raised tile: `mirror-deep` is the token
 * for exactly that (design-system v2 §1), `--radius-card` instead of the 26px
 * bento radius, no shadow, and a `t-body` heading rather than `t-h2`. Nothing
 * new was invented — it is the same palette one step down.
 *
 * The whole header is the disclosure button, so the summary line and the title
 * are both part of its accessible name and the tap target is the full row.
 * `<Collapse>` is the same primitive the password form already used, so the
 * screen still has exactly one disclosure idiom.
 *
 * ⚠ `aria-controls` points at the WRAPPER, not at the panel: `Collapse`
 * unmounts its children when shut, and pointing at an element that does not
 * exist is worse than no `aria-controls` at all.
 */
export function QuietSection({
  title,
  summary,
  icon,
  open,
  onOpenChange,
  persistentAction,
  children,
  stagger,
  tone = 'default',
  collapsible = true,
  className,
}: QuietSectionProps) {
  const panelId = useId()

  const head = (
    <>
      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4',
            tone === 'danger'
              ? 'bg-signal-soft text-signal-ink'
              : 'bg-chalk text-slate border-line-soft border',
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            't-body block font-medium',
            tone === 'danger' ? 'text-signal-ink' : 'text-ink',
          )}
        >
          {title}
        </span>
        <span className="t-meta text-slate block truncate">{summary}</span>
      </span>
    </>
  )

  return (
    <section
      className={cn(
        'rounded-card border',
        tone === 'danger'
          ? 'border-signal/30 bg-signal-soft/50'
          : 'border-line-soft bg-mirror-deep',
        stagger ? 'rise' : null,
        className,
      )}
      style={stagger ? ({ '--stagger': stagger } as CSSProperties) : undefined}
    >
      {collapsible ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpenChange(!open)}
          className="focus-visible:outline-enamel rounded-card flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {head}
          {/* Transform only, and reduced motion cuts the tween — the chevron is
              the state cue, so it must still end up rotated either way. */}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'text-slate size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
              open && 'rotate-180',
            )}
          />
        </button>
      ) : (
        <div className="flex min-h-14 w-full items-center gap-3 px-4 py-3">{head}</div>
      )}

      {persistentAction ? (
        <div className="flex flex-wrap gap-2 px-4 pb-3">{persistentAction}</div>
      ) : null}

      <div id={panelId}>
        {collapsible ? (
          <Collapse open={open}>
            <div className="border-line-soft border-t px-4 py-4">{children}</div>
          </Collapse>
        ) : (
          <div className="border-line-soft border-t px-4 py-4">{children}</div>
        )}
      </div>
    </section>
  )
}
