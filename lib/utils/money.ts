import { toBnDigits, type Locale } from '@/lib/i18n'

export const TAKA = '৳'

/** Money is integer minor units (paisa) everywhere. Format only at the edge. */
export function formatMoney(priceMinor: number, locale: Locale = 'en'): string {
  const taka = Math.round(priceMinor / 100)
  const grouped = taka.toLocaleString('en-US')
  return `${TAKA}${locale === 'bn' ? toBnDigits(grouped) : grouped}`
}

/** For inputs: paisa → whole taka. */
export function minorToTaka(priceMinor: number): number {
  return Math.round(priceMinor / 100)
}

export function takaToMinor(taka: number): number {
  return Math.round(taka * 100)
}

export function sumMinor(values: readonly number[]): number {
  return values.reduce((total, v) => total + v, 0)
}
