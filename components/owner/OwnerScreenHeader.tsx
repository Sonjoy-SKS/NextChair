import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Shared header for every owner screen. The master open/closed switch is passed
 * in as `right` so it stays visible on all of them (§5.5) without this component
 * having to know how it works.
 *
 * ⚠ `right` is hidden at `lg` and up. The desktop shell pins the same switch in
 * the sidebar footer, and two live switches for one salon on one screen is a
 * question ("which one is real?") rather than a convenience.
 *
 * ⚠ `tone` is load-bearing, not decoration. §5.5 says the today board's ground
 * is `ink` — "this screen is a BOARD" — so a white band across the top of it is
 * a bug, not a style choice: it blinds someone reading the board from three
 * metres away in a dim shop. `tone="dark"` is what the board passes; every other
 * owner screen keeps the light bar.
 *
 * Both tones use the v2 glass surfaces (§2). A header floats over scrolling
 * content, which is exactly the structured backdrop glass needs, and
 * `globals.css` already ships the opaque `@supports` fallback for the low-end
 * Android this product targets — so the border and shadow are deliberately left
 * to `.glass` / `.glass-dark` rather than fought with utilities that would lose
 * to unlayered CSS anyway.
 *
 * ⚠ `.sheen` sets `position: relative` from unlayered CSS, which would beat
 * Tailwind's `sticky`. It goes on an inner wrapper, never on the sticky element.
 *
 * No hooks — safe in a Server Component.
 */

export type OwnerHeaderTone = 'light' | 'dark'

/**
 * `form` is a single column of fields and stops being readable past ~48rem.
 * `wide` is a form that grows a second column and a side rail on a laptop.
 * `board` is a grid of chair cards or a day grid and wants the whole room.
 * The header and the screen under it must always be told the same one.
 */
export type OwnerScreenWidth = 'form' | 'wide' | 'board'

const WIDTH: Record<OwnerScreenWidth, string> = {
  form: 'max-w-3xl',
  wide: 'max-w-6xl',
  board: 'max-w-[92rem]',
}

/** One gutter scale, so the header and its content never disagree by a pixel. */
const GUTTER = 'px-4 sm:px-6 lg:px-8'

/**
 * `variant="secondary"` on the today board's ink ground.
 *
 * ⚠ THIS EXISTS BECAUSE OF A REAL BUG, not for tidiness. Five buttons on the
 * board were written as `variant="secondary"` plus `text-chalk`, which left the
 * variant's own `bg-chalk` in place: white text on a white fill. `No-show` on
 * every busy chair, `Reject` on every pending request, `Add walk-in`, `Add a
 * chair` and the offline `Try again` were all label-less rectangles with a
 * visible border and nothing inside them. `tailwind-merge` cannot catch it —
 * `bg-chalk` and `text-chalk` are different property groups, so both survive.
 *
 * The fill has to be overridden explicitly, and it now happens in exactly one
 * place. `chalk/10` over ink reads as a raised panel and keeps the white label
 * far past 4.5:1; `slate-soft` is the border tone that clears 3:1 on ink.
 */
export const BOARD_SECONDARY =
  'border-slate-soft bg-chalk/10 text-chalk hover:border-chalk/40 hover:bg-chalk/20'

export function OwnerScreenHeader({
  title,
  subtitle,
  right,
  tone = 'light',
  width = 'form',
  children,
}: {
  title: string
  subtitle?: string
  right?: ReactNode
  tone?: OwnerHeaderTone
  width?: OwnerScreenWidth
  children?: ReactNode
}) {
  const dark = tone === 'dark'

  return (
    <header className={cn('sticky top-0 z-20', dark ? 'glass-dark' : 'glass')}>
      {/* The lit-from-above hairline only reads on the dark ground. */}
      <div className={cn(dark && 'sheen')}>
        <div className={cn('mx-auto w-full py-3', GUTTER, WIDTH[width])}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className={cn('t-h1 truncate', dark && 'text-chalk')}>{title}</h1>
              {subtitle ? (
                <p className={cn('t-meta mt-0.5 truncate', dark ? 'text-mirror' : 'text-slate')}>
                  {subtitle}
                </p>
              ) : null}
            </div>
            {right ? <div className="shrink-0 lg:hidden">{right}</div> : null}
          </div>
          {children}
        </div>
      </div>
    </header>
  )
}

export function OwnerScreen({
  children,
  width = 'form',
  className,
}: {
  children: ReactNode
  width?: OwnerScreenWidth
  className?: string
}) {
  return (
    <div className={cn('mx-auto w-full py-5 pb-10', GUTTER, WIDTH[width], className)}>
      {children}
    </div>
  )
}
