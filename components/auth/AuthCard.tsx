import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, Check, Scissors } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The shell both auth screens sit in.
 *
 * It owns no copy — every string arrives already translated, so this file stays
 * safe in a Server Component and the dictionary stays the only place English
 * lives.
 *
 * The split is the point. On a phone this is a single column and the form is
 * the first thing under the brand, because somebody usually lands here from a
 * middleware redirect in the middle of trying to do something. From `lg` up,
 * the empty half of the screen carries the brand panel instead of nothing, and
 * the panel is what makes `/signup?as=owner` visibly a different door from
 * `/signup`: `tone="owner"` swaps it to the ink ground the owner dashboard uses.
 *
 * The columns are deliberately NOT 50/50 above `lg`. On a 1920px monitor an
 * even split gives the form a 960px column holding a 448px card, so the form
 * floats in the middle of an empty half-screen. Capping the form column at
 * 40rem and letting the panel take the remainder keeps the card at a readable
 * measure and gives the photograph the space it is actually good at using.
 *
 * Every prop after `className` is additive and optional, so the original
 * `title / subtitle / children / footer` call still renders.
 */

export type AuthCardProps = {
  /** Already translated. The screen title. */
  title: string
  /** Already translated. One line of context, or nothing. */
  subtitle?: string
  children: ReactNode
  /** The "already have an account?" line, or anything else that follows. */
  footer?: ReactNode
  className?: string
  /** `owner` swaps the panel to the dark ground the owner dashboard uses. */
  tone?: 'customer' | 'owner'
  /** Already translated. The product name, shown in the brand mark. */
  brand?: string
  /** Already translated. ALL-CAPS eyebrow above the title — which account this is. */
  eyebrow?: string
  /** Already translated. Panel headline. */
  panelTitle?: string
  /** Already translated. Panel body copy. */
  panelBody?: string
  /** Already translated. Up to three short lines. */
  panelPoints?: string[]
  /** Panel photography. `alt` is required and must describe the photo. */
  image?: { src: string; alt: string }
  /** Already translated. Label for the link back to the marketing page. */
  backLabel?: string
  /** Already translated. A quiet promise along the bottom of the panel. */
  panelFootnote?: string
}

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
  className,
  tone = 'customer',
  brand,
  eyebrow,
  panelTitle,
  panelBody,
  panelPoints,
  image,
  backLabel,
  panelFootnote,
}: AuthCardProps) {
  const owner = tone === 'owner'

  return (
    <div
      className={cn(
        'grid min-h-full flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(28rem,40rem)]',
        className,
      )}
    >
      {/* ── brand panel — desktop only ─────────────────────────────── */}
      <aside
        className="sheen relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
        style={{ background: owner ? 'var(--gradient-ink)' : 'var(--gradient-brand)' }}
      >
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(min-width: 64rem) 60vw, 0px"
            className="object-cover opacity-25"
          />
        ) : null}

        {/* A wash from the bottom so the copy keeps its contrast over the
            brightest part of any photograph. Tokens only — the tint is the
            panel's own ground at low alpha, never a new colour. */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 bg-linear-to-t to-transparent',
            owner ? 'from-ink/60' : 'from-enamel-ink/50',
          )}
        />

        <div className="relative">
          {brand ? (
            <Link href="/" className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-[var(--radius-field)] bg-chalk/15 text-chalk"
              >
                <Scissors className="size-4" />
              </span>
              <span className="t-h2 text-chalk">{brand}</span>
            </Link>
          ) : null}
        </div>

        {/* 44ch rather than 34: at 1920 the panel column is over 1100px wide,
            and a 34ch measure in the middle of it reads as a leftover. */}
        <div className="relative max-w-[44ch]">
          {panelTitle ? <h2 className="t-display text-balance text-chalk">{panelTitle}</h2> : null}
          {panelBody ? <p className="t-lead mt-4 text-pretty text-mirror/85">{panelBody}</p> : null}

          {panelPoints?.length ? (
            <ul className="mt-8 flex flex-col gap-3">
              {panelPoints.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-chalk/20 text-chalk"
                  >
                    <Check className="size-3" />
                  </span>
                  <span className="t-body text-mirror/90">{point}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="relative">
          {panelFootnote ? (
            <p className="t-meta text-mirror/70">{panelFootnote}</p>
          ) : (
            <span aria-hidden="true" className="block" />
          )}
        </div>
      </aside>

      {/* ── the form column ────────────────────────────────────────── */}
      <div className="mesh relative flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-[30rem]">
          {brand ? (
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <Link href="/" className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex size-8 items-center justify-center rounded-[var(--radius-field)] text-chalk"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  <Scissors className="size-4" />
                </span>
                <span className="t-h2 text-ink">{brand}</span>
              </Link>
            </div>
          ) : null}

          <div className={cn(brand && 'mt-8 lg:mt-0')}>
            {eyebrow ? (
              <p
                className={cn(
                  't-print inline-flex items-center rounded-[var(--radius-pill)] border px-3 py-1.5',
                  owner
                    ? 'border-line bg-ink text-chalk'
                    : 'border-line bg-enamel-soft text-enamel-ink',
                )}
              >
                {eyebrow}
              </p>
            ) : null}

            <h1 className={cn('t-display text-balance text-ink', eyebrow && 'mt-4')}>{title}</h1>
            {subtitle ? (
              <p className="t-body mt-2 max-w-[52ch] text-pretty text-slate">{subtitle}</p>
            ) : null}
          </div>

          <div className="bento mt-6 p-5 shadow-[var(--shadow-md)] sm:p-6 lg:p-7">{children}</div>

          {footer ? <div className="mt-5 text-center">{footer}</div> : null}

          {backLabel ? (
            <p className="mt-6 text-center">
              <Link
                href="/"
                className="t-meta inline-flex min-h-11 items-center gap-1.5 text-slate transition-colors duration-[var(--duration-fast)] hover:text-ink"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                {backLabel}
              </Link>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default AuthCard
