import 'server-only'
import { cookies } from 'next/headers'
import {
  createTranslator,
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
  type Translator,
} from './index'

export async function getLocale(): Promise<Locale> {
  const store = await cookies()
  const value = store.get(LOCALE_COOKIE)?.value
  return isLocale(value) ? value : DEFAULT_LOCALE
}

/** Server Components read the dictionary through this. */
export async function getT(): Promise<Translator> {
  return createTranslator(await getLocale())
}

export async function getLocaleAndT(): Promise<{ locale: Locale; t: Translator }> {
  const locale = await getLocale()
  return { locale, t: createTranslator(locale) }
}
