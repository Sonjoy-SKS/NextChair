import { Anek_Bangla, Space_Mono } from 'next/font/google'

/**
 * One family covers Bangla and Latin, so there is no fallback jump when the
 * locale flips. The whole typographic concept lives on the `wdth` axis:
 * headings are the same face squeezed to 75%, exactly like a hand-painted
 * signboard. See docs/01-DESIGN-SYSTEM.md §3.
 */
export const anek = Anek_Bangla({
  subsets: ['bengali', 'latin'],
  // ⚠ The design system spec lists `weight: ['400','500','700']` alongside
  // `axes`, but next/font rejects that combination: axes may only be requested
  // for a genuinely variable font, which means the weight axis has to stay
  // variable too. Omitting `weight` loads the full variable font, so the 400 /
  // 500 / 700 the type scale asks for still render — they come off the `wght`
  // axis at runtime instead of being three static cuts, which is also smaller.
  axes: ['wdth'],
  variable: '--font-anek',
  display: 'swap',
})

/** Reserved for token numbers, wait minutes and prices. Nowhere else. */
export const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-space',
  display: 'swap',
})
