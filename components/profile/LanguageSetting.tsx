'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { setLocale } from '@/lib/actions/locale'
import { useLocale } from '@/lib/i18n/client'
import { LOCALES, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * The full-size counterpart of the two-letter toggle in the header.
 *
 * The round trip is the whole point: `setLocale` writes the `nc_locale` cookie,
 * `router.refresh()` re-runs the Server Components, `app/layout.tsx` reads the
 * cookie back through `getLocale()` and hands the new locale to the
 * `LocaleProvider`. The next paint is Bangla — including this component's own
 * labels — with no client-side dictionary swap and no flash of English.
 *
 * Unlike the two preferences beside it on the account screen, this one is a
 * COOKIE, so it follows the reader to every device they sign in on. That
 * difference is why the other rows carry a "this device only" note and this one
 * does not.
 *
 * It renders the control only. The label and hint belong to the `SettingRow`
 * around it, so all three preference rows line up on one grid.
 */

const OPTION_KEY = {
  en: 'profile.english',
  bn: 'profile.bangla',
} as const satisfies Record<Locale, 'profile.english' | 'profile.bangla'>

export function LanguageSetting({ className }: { className?: string }) {
  const { locale, t } = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function choose(next: Locale) {
    if (pending || next === locale) return
    startTransition(async () => {
      await setLocale(next)
      router.refresh()
    })
  }

  return (
    <div
      role="group"
      aria-label={t('profile.language')}
      className={cn('flex flex-wrap gap-2', className)}
    >
      {LOCALES.map((option) => {
        const active = option === locale
        return (
          <button
            key={option}
            type="button"
            lang={option}
            aria-pressed={active}
            disabled={pending}
            onClick={() => choose(option)}
            className={cn(
              't-body inline-flex h-11 min-w-28 items-center justify-center gap-2 rounded-[var(--radius-card)] border px-4 transition-colors duration-150 disabled:opacity-50',
              'focus-visible:outline-enamel focus-visible:outline-2 focus-visible:outline-offset-2',
              active
                ? 'border-enamel bg-enamel text-chalk'
                : 'border-line bg-chalk text-ink hover:bg-mirror',
            )}
          >
            {/* Selection is a mark as well as a fill, never colour alone. */}
            <Check
              aria-hidden="true"
              className={cn('size-4', active ? 'opacity-100' : 'opacity-0')}
            />
            {t(OPTION_KEY[option])}
          </button>
        )
      })}
    </div>
  )
}

export default LanguageSetting
