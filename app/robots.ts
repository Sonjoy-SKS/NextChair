import type { MetadataRoute } from 'next'

/**
 * Public: the marketing page and the salon pages — those are the only URLs a
 * stranger has any business landing on from a search result.
 *
 * Everything behind a session is disallowed. Not as a security control (the
 * guards do that) but because a crawler following a `/serial/…` link would only
 * ever index a login redirect, and because a wait board is worthless as a
 * cached search result — it is a number that is true for about twenty seconds.
 */
const PRIVATE_PATHS = [
  '/dashboard',
  '/admin',
  '/api',
  '/serial',
  '/bookings',
  '/profile',
  // Not in the brief's list, but it is a signed-in inbox and belongs with them.
  '/notifications',
]

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/salon/'],
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
