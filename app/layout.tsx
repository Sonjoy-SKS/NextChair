import type { Metadata, Viewport } from 'next'
import { anek, spaceMono } from './fonts'
import { Providers } from './providers'
import { getLocale } from '@/lib/i18n/server'
import { translate } from '@/lib/i18n'
import './globals.css'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const name = translate(locale, 'app.name')
  const title = `${name} — ${translate(locale, 'marketing.tagline')}`
  const description = translate(locale, 'app.description')

  return {
    title: { default: title, template: `%s · ${name}` },
    description,
    applicationName: name,
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
    openGraph: { title, description, siteName: name, type: 'website', locale },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  /**
   * The page ground, so the browser chrome does not flash white on load.
   * This is `--color-mirror` — oklch(0.974 0.005 250) — resolved to sRGB by
   * hand, because a viewport theme colour cannot reference a CSS variable.
   * If `--color-mirror` is ever retuned in globals.css, retune this with it.
   */
  themeColor: '#F4F7FA',
}

/**
 * Fonts: `anek.variable` publishes `--font-anek` and `spaceMono.variable`
 * publishes `--font-space`; globals.css maps them to `--font-display` /
 * `--font-body` and `--font-token`. Both must sit on the same element, and it
 * has to be `<html>`, because portalled overlays (dialog, sheet, select) render
 * outside `<body>`'s subtree in some Base UI configurations.
 *
 * ⚠ `PageTransition` is deliberately NOT wrapped around `children` here, though
 * the motion kit provides it. `motion` renders its `initial` styles during SSR,
 * so a root-level transition ships `opacity: 0` on the entire document and the
 * page stays blank until the JS bundle has downloaded and hydrated. On the
 * mid-range Android and slow connection this product is actually used on, that
 * trades a 400 ms fade for seconds of white — and design-system v2 §5 is
 * explicit that motion must never gate content. Route-level entrances are done
 * with the CSS `.rise` helper on server-rendered markup instead, which animates
 * without ever hiding anything from a browser that has not run any JS.
 */
export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const locale = await getLocale()

  return (
    <html
      lang={locale}
      className={`${anek.variable} ${spaceMono.variable} h-full antialiased`}
    >
      <body className="bg-mirror text-ink flex min-h-full flex-col">
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  )
}
