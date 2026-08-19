import type { CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  Clock,
  DoorOpen,
  MapPin,
  Scissors,
  ShieldCheck,
  Ticket,
  Wallet,
} from 'lucide-react'
import { LanguageToggle } from '@/components/nav/LanguageToggle'
import { buttonVariants } from '@/components/ui/button'
import { Reveal, Stagger, StaggerItem } from '@/components/motion'
import { getSessionUser, homePathForRole } from '@/lib/auth/guards'
import { getLocaleAndT } from '@/lib/i18n/server'
import { localiseDigits } from '@/lib/i18n'
import type { MessageKey } from '@/lib/i18n'
import type { Role } from '@/lib/db/schema'
import { cn } from '@/lib/utils'
import { LiveBoardDemo } from './_components/LiveBoardDemo'
import { StatCounter } from './_components/StatCounter'

/**
 * The public front door.
 *
 * The thesis has to survive the first screen: **NextChair is a live wait-time
 * board first and a booking app second** (blueprint §1). So the hero is not a
 * photograph with a form on it — it is the board, moving, next to the headline.
 * Somebody who reads nothing else has still watched the product work.
 *
 * The board is `LiveBoardDemo`, and it is labelled as an example belonging to
 * no real shop. See the honesty note in that file: a marketing page showing a
 * live-looking wait time beside a real salon's name is exactly the lie this
 * product exists to remove (blueprint §11.10).
 *
 * This file is a Server Component and stays one. The only client leaves are the
 * ticking board, the counted stats, and the `Reveal` / `Stagger` wrappers —
 * everything they contain is still rendered on the server and handed to them as
 * children, so the page's text exists in the HTML before any JS runs.
 */

/* Salon photography, same Unsplash host and query shape as lib/db/seed.ts. */
const PHOTO = {
  hero: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=1200&q=70',
  customers: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=1000&q=70',
  owners: 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?w=1000&q=70',
  gallery: [
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=700&q=70',
    'https://images.unsplash.com/photo-1562322140-8baeececf3df?w=700&q=70',
    'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?w=700&q=70',
    'https://images.unsplash.com/photo-1580618672591-eb180b1a973f?w=700&q=70',
  ],
} as const

const GALLERY_ALT: MessageKey[] = [
  'mk.altGallery1',
  'mk.altGallery2',
  'mk.altGallery3',
  'mk.altGallery4',
]

/**
 * One measure for the whole page.
 *
 * 80rem rather than the 72rem this used to be: at 1152px the hero read as a
 * tablet layout that had been centred on a monitor, and the two-column sections
 * had no room to be two columns. 80rem is wide enough for the hero to compose
 * and still narrow enough that no line of body copy runs past about 70
 * characters — which is the number that actually decides whether a paragraph is
 * readable on a 1920px screen.
 */
const SHELL = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8'

/** Vertical rhythm for a full-width section, growing with the viewport. */
const SECTION = 'py-16 lg:py-24 xl:py-28'

export default async function MarketingPage() {
  const { locale, t } = await getLocaleAndT()
  const user = await getSessionUser()

  const role: Role | null = user
    ? user.role === 'owner' || user.role === 'admin'
      ? user.role
      : 'customer'
    : null

  const homeLabel: MessageKey =
    role === 'owner' ? 'owner.dashboard' : role === 'admin' ? 'profile.adminPanel' : 'err.goHome'

  /**
   * `/home` sits behind the middleware gate, so sending a signed-out visitor
   * there lands them on a login form under a button that said "find a chair" —
   * the verb has to survive the whole flow (design-system §7.3). Signed out,
   * the honest next step is the account they will need anyway.
   */
  const findChairHref =
    role === null ? '/signup' : role === 'customer' ? '/home' : homePathForRole(role)

  const steps: { title: MessageKey; body: MessageKey; icon: typeof Clock }[] = [
    { title: 'marketing.step1Title', body: 'marketing.step1Body', icon: Clock },
    { title: 'marketing.step2Title', body: 'marketing.step2Body', icon: Ticket },
    { title: 'marketing.step3Title', body: 'marketing.step3Body', icon: DoorOpen },
  ]

  const customerPoints: MessageKey[] = [
    'mk.customerPoint1',
    'mk.customerPoint2',
    'mk.customerPoint3',
    'mk.customerPoint4',
  ]

  const ownerPoints: MessageKey[] = [
    'mk.ownerPoint1',
    'mk.ownerPoint2',
    'mk.ownerPoint3',
    'mk.ownerPoint4',
  ]

  const honestPoints: { key: MessageKey; icon: typeof Wallet }[] = [
    { key: 'mk.honestPoint1', icon: ShieldCheck },
    { key: 'mk.honestPoint2', icon: Wallet },
    { key: 'mk.honestPoint3', icon: MapPin },
  ]

  const navLinks: { href: string; label: MessageKey }[] = [
    { href: '#how', label: 'marketing.how' },
    { href: '#customers', label: 'mk.customersEyebrow' },
    { href: '#owners', label: 'marketing.forOwners' },
  ]

  return (
    // `overflow-x-clip`, not `overflow-x-hidden`: the decorative hero blooms are
    // deliberately positioned outside their box (`-left-16`, `right-0`) and were
    // pushing the document 2px past the viewport at 390px. `hidden` would fix it
    // too, but it creates a scroll container, and that silently kills the sticky
    // header inside. `clip` clips without becoming a scroll container.
    <div className="flex min-h-full flex-1 flex-col overflow-x-clip bg-mirror">
      {/* An entrance animation must never be the reason content is invisible
          (design-system v2 §5). `motion` renders its `initial` styles during
          SSR, so with scripting off every `Reveal` and `StaggerItem` would stay
          at opacity 0 forever. This un-hides them, and swaps each counted stat
          for its plain, already-correct number. */}
      <noscript>
        <style>{`.reveal-guard{opacity:1!important;transform:none!important}.stat-live{display:none!important}.stat-static{display:inline!important}`}</style>
      </noscript>

      {/* Parked above the viewport rather than behind `sr-only`, so nothing
          depends on which of `not-sr-only` and `absolute` Tailwind emits last. */}
      <a
        href="#main"
        className="t-meta fixed -top-16 left-3 z-50 rounded-[var(--radius-field)] bg-ink px-4 py-3 font-semibold text-chalk shadow-[var(--shadow-lg)] transition-[top] duration-[var(--duration-fast)] focus-visible:top-3 motion-reduce:transition-none"
      >
        {t('mk.skipToContent')}
      </a>

      {/* ── header ───────────────────────────────────────────────────── */}
      <header className="glass sticky top-0 z-40">
        <div className={cn(SHELL, 'flex h-16 items-center justify-between gap-3')}>
          <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-[var(--radius-field)] text-chalk shadow-[var(--shadow-sm)]"
              style={{ background: 'var(--gradient-brand)' }}
            >
              <Scissors className="size-4" />
            </span>
            <span className="t-h2 text-ink">{t('app.name')}</span>
          </Link>

          <nav aria-label={t('mk.footerNav')} className="hidden items-center gap-1 md:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="t-meta inline-flex min-h-11 items-center rounded-[var(--radius-pill)] px-3 text-slate transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.06] hover:text-ink"
              >
                {t(link.label)}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* The public pages had no language switch at all — it was mounted only
                in the customer and admin shells, both of which are behind a login.
                A Bangla-first visitor met an English front door with no way out of
                it, on a product whose whole vocabulary is Bangla. */}
            <LanguageToggle />
            {role ? (
              <Link
                href={homePathForRole(role)}
                className={cn(buttonVariants({ variant: 'primary', size: 'md' }))}
              >
                {t(homeLabel)}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={cn(buttonVariants({ variant: 'ghost', size: 'md' }), 'px-3')}
                >
                  {t('auth.login')}
                </Link>
                <Link
                  href="/signup"
                  className={cn(
                    buttonVariants({ variant: 'primary', size: 'md' }),
                    // Hidden on the narrowest screens so the language toggle
                    // fits. The hero CTA below is the same action.
                    'hidden sm:inline-flex',
                  )}
                >
                  {t('auth.signup')}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        {/* ── hero ───────────────────────────────────────────────────── */}
        <section className="mesh relative overflow-hidden">
          {/* The blooms give the glass above them something moving to refract.
              Transform-only, 24 s, so they never cost a repaint. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* `.float` sets the whole `animation` shorthand, which resets the
                delay — so the offsets have to be inline to win. */}
            <span className="float absolute -top-24 -left-16 size-64 rounded-[var(--radius-pill)] bg-enamel/25 blur-3xl sm:size-80" />
            <span
              className="float absolute -top-10 right-0 size-56 rounded-[var(--radius-pill)] bg-violet/20 blur-3xl sm:size-72"
              style={{ animationDelay: '-9s' }}
            />
            <span
              className="float absolute -bottom-24 left-1/3 size-56 rounded-[var(--radius-pill)] bg-amber/20 blur-3xl sm:size-72"
              style={{ animationDelay: '-16s' }}
            />
          </div>

          {/* The right column grows with the viewport instead of staying pinned
              at 26rem: at 1920 a fixed 416px board left the headline column two
              and a half times as wide as it needed to be, which is what makes a
              hero read as a phone page that was stretched. */}
          <div
            className={cn(
              SHELL,
              'relative grid gap-10 pt-12 pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-12 lg:pt-20 lg:pb-24 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] xl:gap-16 xl:pt-24 xl:pb-28',
            )}
          >
            <div className="rise flex flex-col items-start">
              <span className="t-print inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-line bg-chalk/70 px-3 py-1.5 text-enamel-ink shadow-[var(--shadow-xs)]">
                <span aria-hidden="true" className="pulse-live block size-2 rounded-[var(--radius-pill)] bg-enamel" />
                {t('mk.eyebrow')}
              </span>

              <h1 className="t-hero mt-5 max-w-[14ch] text-balance text-ink">
                {t('mk.heroTitleA')}{' '}
                <span className="t-gradient">{t('mk.heroTitleB')}</span>
              </h1>

              <p className="t-lead mt-5 max-w-[48ch] text-pretty text-slate">{t('mk.heroLead')}</p>

              <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  href={findChairHref}
                  className={cn(
                    buttonVariants({ variant: 'primary', size: 'lg' }),
                    'w-full sm:w-auto',
                  )}
                >
                  {t('marketing.ctaCustomer')}
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link
                  href="/signup?as=owner"
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'lg' }),
                    'w-full sm:w-auto',
                  )}
                >
                  {t('marketing.ctaOwner')}
                </Link>
              </div>

              <p className="t-meta mt-4 text-slate">{t('mk.heroNote')}</p>

              {/* Honest numbers only: a poll interval, a commission, a button
                  count. Nothing here is a market size.

                  Three columns at every width. Two columns left the third stat
                  alone on a second row with an empty cell beside it, which is
                  the kind of dead space that makes a hero look unfinished. */}
              <div className="glass mt-9 grid w-full grid-cols-3 gap-x-3 gap-y-5 rounded-[var(--radius-tile)] px-4 py-5 sm:gap-x-5 sm:px-6 xl:mt-10">
                <StatCounter
                  value={20}
                  suffix={t('mk.statRefreshSuffix')}
                  label={t('mk.statRefreshLabel')}
                />
                <StatCounter
                  value={0}
                  suffix={t('mk.statCommissionSuffix')}
                  label={t('mk.statCommissionLabel')}
                />
                <StatCounter value={2} label={t('mk.statButtonsLabel')} />
              </div>
            </div>

            {/* The photograph is the ground; the board floats on it. */}
            {/* `--stagger` is what `.rise` reads for its delay (design-system v2 §5). */}
            <div
              className="rise flex flex-col"
              style={{ '--stagger': '120ms' } as CSSProperties}
            >
              <div
                className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-tile)] shadow-[var(--shadow-lg)]"
                style={{ background: 'var(--gradient-ink)' }}
              >
                <Image
                  src={PHOTO.hero}
                  alt={t('mk.altHero')}
                  fill
                  priority
                  sizes="(min-width: 1280px) 30rem, (min-width: 1024px) 26rem, 100vw"
                  className="object-cover"
                />
              </div>

              <LiveBoardDemo className="z-10 mx-2 -mt-14 sm:mx-6 lg:mx-3 lg:-mt-28 xl:mx-4 xl:-mt-32" />
            </div>
          </div>
        </section>

        {/* ── how it works ───────────────────────────────────────────── */}
        <section id="how" className="scroll-mt-20 border-t border-line bg-chalk">
          <div className={cn(SHELL, SECTION)}>
            <Reveal className="reveal-guard max-w-[62ch]">
              <p className="t-print text-enamel-ink">{t('mk.howEyebrow')}</p>
              <h2 className="t-display mt-3 text-balance text-ink">{t('marketing.how')}</h2>
              <p className="t-lead mt-4 text-pretty text-slate">{t('mk.howLead')}</p>
            </Reveal>

            <Stagger as="ol" className="mt-10 grid gap-4 md:grid-cols-3 lg:gap-6 xl:mt-14">
              {steps.map((step, i) => {
                const Icon = step.icon
                return (
                  <StaggerItem key={step.title} as="li" className="reveal-guard">
                    <div className="bento lift h-full p-6 lg:p-8">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          aria-hidden="true"
                          className="flex size-11 items-center justify-center rounded-[var(--radius-field)] bg-enamel-soft text-enamel-ink"
                        >
                          <Icon className="size-5" />
                        </span>
                        <span aria-hidden="true" className="t-num text-2xl text-line">
                          {localiseDigits(i + 1, locale)}
                        </span>
                      </div>
                      <h3 className="t-h1 mt-5 text-ink">{t(step.title)}</h3>
                      <p className="t-body mt-2 text-pretty text-slate">{t(step.body)}</p>
                    </div>
                  </StaggerItem>
                )
              })}
            </Stagger>
          </div>
        </section>

        {/* ── for customers ──────────────────────────────────────────── */}
        <section id="customers" className="scroll-mt-20 border-t border-line">
          <div
            className={cn(
              SHELL,
              SECTION,
              'grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16 xl:gap-20',
            )}
          >
            <Reveal className="reveal-guard" direction="right">
              <div
                className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-tile)] shadow-[var(--shadow-md)]"
                style={{ background: 'var(--gradient-ink)' }}
              >
                <Image
                  src={PHOTO.customers}
                  alt={t('mk.altCustomers')}
                  fill
                  sizes="(min-width: 1024px) 38rem, 100vw"
                  className="object-cover"
                />
              </div>
            </Reveal>

            <Reveal className="reveal-guard max-w-[62ch]" direction="left">
              <p className="t-print text-enamel-ink">{t('mk.customersEyebrow')}</p>
              <h2 className="t-display mt-3 text-balance text-ink">{t('mk.customersTitle')}</h2>
              <p className="t-lead mt-4 text-pretty text-slate">{t('mk.customersBody')}</p>

              <ul className="mt-6 flex flex-col gap-3">
                {customerPoints.map((point) => (
                  <PointRow key={point} text={t(point)} />
                ))}
              </ul>

              <Link
                href={findChairHref}
                className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'mt-7')}
              >
                {t('marketing.ctaCustomer')}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Reveal>
          </div>
        </section>

        {/* ── for owners ─────────────────────────────────────────────── */}
        <section id="owners" className="scroll-mt-20">
          <div className={cn(SHELL, 'py-8 lg:py-12 xl:py-16')}>
            <Reveal className="reveal-guard">
              <div
                className="sheen relative overflow-hidden rounded-[var(--radius-tile)] shadow-[var(--shadow-lg)]"
                style={{ background: 'var(--gradient-ink)' }}
              >
                <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:items-center lg:gap-14 xl:gap-20 xl:p-14">
                  <div className="max-w-[58ch]">
                    <p className="t-print text-enamel-lift">{t('mk.ownersEyebrow')}</p>
                    <h2 className="t-display mt-3 text-balance text-chalk">
                      {t('mk.ownersTitle')}
                    </h2>
                    <p className="t-lead mt-4 max-w-[46ch] text-pretty text-mirror/80">
                      {t('marketing.forOwnersBody')}
                    </p>

                    <ul className="mt-6 flex flex-col gap-3">
                      {ownerPoints.map((point) => (
                        <PointRow key={point} text={t(point)} tone="dark" />
                      ))}
                    </ul>

                    <Link
                      href="/signup?as=owner"
                      className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'mt-8')}
                    >
                      {t('marketing.ctaOwner')}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                    <p className="t-meta mt-3 text-mirror/70">{t('mk.ownersFootnote')}</p>
                  </div>

                  <div
                    className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-md)]"
                    style={{ background: 'var(--gradient-brand)' }}
                  >
                    <Image
                      src={PHOTO.owners}
                      alt={t('mk.altOwners')}
                      fill
                      sizes="(min-width: 1024px) 34rem, 100vw"
                      className="object-cover"
                    />
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── real shops ─────────────────────────────────────────────── */}
        <section className="border-t border-line bg-chalk">
          <div className={cn(SHELL, SECTION)}>
            <Reveal className="reveal-guard max-w-[62ch]">
              <p className="t-print text-enamel-ink">{t('mk.galleryEyebrow')}</p>
              <h2 className="t-display mt-3 text-balance text-ink">{t('mk.galleryTitle')}</h2>
              <p className="t-lead mt-4 text-pretty text-slate">{t('mk.galleryBody')}</p>
            </Reveal>

            {/* One aspect ratio for all four.
                The previous `i % 3 === 0 ? 3/4 : square` alternation put a
                portrait next to a square in every grid row, at two columns and
                at four — so a row was always as tall as the portrait and the
                squares sat over a strip of empty page. Four matching portraits
                read as a contact sheet, which is what this section is. */}
            <Stagger className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:mt-14">
              {PHOTO.gallery.map((src, i) => (
                <StaggerItem key={src} className="reveal-guard">
                  <div
                    className="relative aspect-[4/5] w-full overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-sm)]"
                    style={{ background: 'var(--gradient-ink)' }}
                  >
                    <Image
                      src={src}
                      alt={t(GALLERY_ALT[i])}
                      fill
                      sizes="(min-width: 1024px) 20rem, 50vw"
                      className="object-cover"
                    />
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </section>

        {/* ── the honest scope note ──────────────────────────────────── */}
        <section className="border-t border-line">
          <div className={cn(SHELL, SECTION)}>
            <Reveal className="reveal-guard">
              <div className="bento p-6 sm:p-10 xl:p-14">
                <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center lg:gap-14">
                  <div>
                    <p className="t-print text-amber-ink">{t('mk.honestEyebrow')}</p>
                    <h2 className="t-display mt-3 text-balance text-ink">
                      {t('mk.honestTitle')}
                    </h2>
                    <p className="t-lead mt-4 max-w-[62ch] text-pretty text-slate">
                      {t('mk.honestBody')}
                    </p>
                  </div>

                  <ul className="flex flex-col gap-3">
                    {honestPoints.map(({ key, icon: Icon }) => (
                      <li
                        key={key}
                        className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-mirror px-4 py-3"
                      >
                        <span
                          aria-hidden="true"
                          className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-field)] bg-chalk text-enamel-ink shadow-[var(--shadow-xs)]"
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="t-body text-ink">{t(key)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── closing call to action ─────────────────────────────────── */}
        <section className="mesh relative overflow-hidden border-t border-line">
          <div className={cn(SHELL, SECTION, 'text-center')}>
            <Reveal className="reveal-guard flex flex-col items-center">
              <h2 className="t-display max-w-[18ch] text-balance text-ink">
                {t('mk.closeTitle')}
              </h2>
              <p className="t-lead mt-4 max-w-[44ch] text-pretty text-slate">
                {t('mk.closeBody')}
              </p>
              <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  href={findChairHref}
                  className={cn(
                    buttonVariants({ variant: 'primary', size: 'lg' }),
                    'w-full sm:w-auto',
                  )}
                >
                  {t('marketing.ctaCustomer')}
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link
                  href="/signup?as=owner"
                  className={cn(
                    buttonVariants({ variant: 'secondary', size: 'lg' }),
                    'w-full sm:w-auto',
                  )}
                >
                  {t('marketing.ctaOwner')}
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* ── footer ───────────────────────────────────────────────────── */}
      <footer className="border-t border-line bg-chalk">
        <div className={cn(SHELL, 'py-12 lg:py-16')}>
          {/* The brand block takes two of the four columns on a wide screen, so
              the two link lists sit at a readable distance from it instead of
              being flung to the far right edge by an `auto` track. */}
          <div className="grid gap-8 sm:grid-cols-2 sm:gap-12 lg:grid-cols-4 lg:gap-10">
            <div className="max-w-[38ch] lg:col-span-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex size-8 items-center justify-center rounded-[var(--radius-field)] text-chalk"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  <Scissors className="size-4" />
                </span>
                <span className="t-h2 text-ink">{t('app.name')}</span>
              </div>
              <p className="t-body mt-3 text-slate">{t('app.description')}</p>
              <p className="t-meta mt-4 text-slate">{t('marketing.honest')}</p>
            </div>

            <nav aria-label={t('mk.footerNav')}>
              <p className="t-print text-slate">{t('mk.footerNav')}</p>
              <ul className="mt-3 flex flex-col gap-1">
                {navLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="t-body inline-flex min-h-11 items-center text-slate transition-colors duration-[var(--duration-fast)] hover:text-ink"
                    >
                      {t(link.label)}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label={t('mk.footerAccount')}>
              <p className="t-print text-slate">{t('mk.footerAccount')}</p>
              <ul className="mt-3 flex flex-col gap-1">
                <li>
                  <Link
                    href="/login"
                    className="t-body inline-flex min-h-11 items-center text-slate transition-colors duration-[var(--duration-fast)] hover:text-ink"
                  >
                    {t('auth.login')}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup"
                    className="t-body inline-flex min-h-11 items-center text-slate transition-colors duration-[var(--duration-fast)] hover:text-ink"
                  >
                    {t('auth.signup')}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup?as=owner"
                    className="t-body inline-flex min-h-11 items-center text-slate transition-colors duration-[var(--duration-fast)] hover:text-ink"
                  >
                    {t('auth.signupOwner')}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
            <p className="t-meta text-slate">
              {t('mk.footerRights', {
                year: localiseDigits(new Date().getFullYear(), locale),
              })}
            </p>
            {/* `slate-soft` is 2.8:1 on chalk — a placeholder tone, not a body
                tone. This is real copy, so it takes `slate` (4.7:1). */}
            <p className="t-meta text-slate">{t('marketing.tagline')}</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

/** A checked line in a benefit list. The tick is a shape cue, never the message. */
function PointRow({ text, tone = 'light' }: { text: string; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark'
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-pill)]',
          dark ? 'bg-enamel-lift/20 text-enamel-lift' : 'bg-enamel-soft text-enamel-ink',
        )}
      >
        <Check className="size-3" />
      </span>
      <span className={cn('t-body text-pretty', dark ? 'text-mirror/85' : 'text-ink')}>{text}</span>
    </li>
  )
}
