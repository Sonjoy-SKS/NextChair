import { en, type MessageKey } from './en'
import { bn } from './bn'

export type Locale = 'en' | 'bn'
export const LOCALES: Locale[] = ['en', 'bn']
export const DEFAULT_LOCALE: Locale = 'en'
export const LOCALE_COOKIE = 'nc_locale'

export type { MessageKey }

const dictionaries = { en, bn } as const

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'bn'
}

/** `{name}` placeholders are replaced positionally by key. Missing keys are left as-is. */
function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in params ? String(params[key]) : whole,
  )
}

/**
 * Bangla falls back to English key by key, so a half-translated dictionary
 * degrades to English instead of showing a raw key.
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const localised = locale === 'bn' ? (dictionaries.bn[key] ?? en[key]) : en[key]
  return interpolate(localised, params)
}

export type Translator = (key: MessageKey, params?: Record<string, string | number>) => string

export function createTranslator(locale: Locale): Translator {
  return (key, params) => translate(locale, key, params)
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']

/**
 * Customer-facing tickets show Bangla numerals; the owner dashboard keeps Latin
 * digits because they are faster to scan while working (design-system §3).
 */
export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)])
}

export function localiseDigits(value: string | number, locale: Locale): string {
  return locale === 'bn' ? toBnDigits(value) : String(value)
}
