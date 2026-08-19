import { describe, expect, it } from 'vitest'
import { formatMoney, minorToTaka, sumMinor, TAKA, takaToMinor } from '@/lib/utils/money'

/*
 * Money is integer minor units (paisa) everywhere, formatted only at the edge.
 * A float in this codebase is a bug: 0.1 + 0.2 is not 0.3, and a customer who
 * is quoted ৳449.99999 stops trusting the app.
 */

describe('formatMoney', () => {
  it('renders 45000 paisa as ৳450', () => {
    expect(formatMoney(45000)).toBe('৳450')
    expect(formatMoney(45000)).toBe(`${TAKA}450`)
  })

  it('renders free and small amounts without decimals', () => {
    expect(formatMoney(0)).toBe('৳0')
    expect(formatMoney(5000)).toBe('৳50')
  })

  it('groups thousands', () => {
    expect(formatMoney(1_250_000)).toBe('৳12,500')
  })

  it('renders Bangla digits when the reader is reading Bangla', () => {
    expect(formatMoney(45000, 'bn')).toBe('৳৪৫০')
  })
})

describe('minor unit conversion', () => {
  it('round-trips taka → paisa → taka', () => {
    for (const taka of [0, 1, 49, 450, 12_500]) {
      expect(minorToTaka(takaToMinor(taka))).toBe(taka)
    }
  })

  it('keeps everything an integer', () => {
    expect(Number.isInteger(takaToMinor(449.5))).toBe(true)
    expect(Number.isInteger(minorToTaka(45001))).toBe(true)
  })

  it('sums an appointment’s item snapshots exactly', () => {
    // The classic float failure: 0.1 + 0.2. In paisa it is just 10 + 20.
    expect(sumMinor([10, 20])).toBe(30)
    expect(sumMinor([45000, 12000, 8000])).toBe(65000)
    expect(sumMinor([])).toBe(0)
  })
})
