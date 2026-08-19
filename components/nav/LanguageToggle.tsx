'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useT } from '@/lib/i18n/client'
import { setLocale } from '@/lib/actions/locale'
import { cn } from '@/lib/utils'

/**
 * Bangla is a first-class language here, not a settings-page afterthought — the
 * word the product is named after is সিরিয়াল. The toggle is two letters wide so
 * it can sit in a 56px header next to the profile button.
 */
export function LanguageToggle({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const { locale } = useLocale()
  const t = useT()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const next = locale === 'en' ? 'bn' : 'en'

  return (
    <button
      type="button"
      disabled={pending}
      // `lang` matters as much as the label: without it an English-voiced
      // screen reader tries to pronounce the Bengali name as English.
      lang={next}
      aria-label={t(next === 'bn' ? 'lang.switchToBn' : 'lang.switchToEn')}
      onClick={() =>
        startTransition(async () => {
          await setLocale(next)
          router.refresh()
        })
      }
      className={cn(
        'inline-flex h-11 min-w-11 items-center justify-center rounded-[var(--radius-pill)] px-3',
        't-meta transition-colors duration-150 disabled:opacity-50',
        tone === 'dark'
          ? 'text-chalk/80 hover:bg-chalk/10'
          : 'text-slate hover:bg-ink/5 hover:text-ink',
      )}
    >
      {next === 'bn' ? 'বাং' : 'EN'}
    </button>
  )
}
