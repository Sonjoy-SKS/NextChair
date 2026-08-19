'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import {
  createTranslator,
  DEFAULT_LOCALE,
  localiseDigits,
  type Locale,
  type Translator,
} from './index'

type LocaleContextValue = {
  locale: Locale
  t: Translator
  /** Render digits in the reader's numeral system. */
  n: (value: string | number) => string
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      t: createTranslator(locale),
      n: (v) => localiseDigits(v, locale),
    }),
    [locale],
  )
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext)
  if (!ctx) {
    // A client component rendered outside the provider still has to say something
    // sensible rather than crash the screen.
    return {
      locale: DEFAULT_LOCALE,
      t: createTranslator(DEFAULT_LOCALE),
      n: (v) => String(v),
    }
  }
  return ctx
}

/** Shorthand for the common case. */
export function useT(): Translator {
  return useLocale().t
}
