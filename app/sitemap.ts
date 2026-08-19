import type { MetadataRoute } from 'next'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { salons } from '@/lib/db/schema'

/**
 * The marketing page plus every salon that is actually live.
 *
 * `draft`, `pending` and `suspended` salons are left out on purpose — listing a
 * salon that a customer cannot book is worse than not listing it, and a
 * suspended shop should disappear from search rather than keep its rank.
 *
 * Generated per request rather than at build time: the app reads its database
 * through PGlite, and a build should not need one (blueprint §9.6 keeps
 * migrations out of the build for the same reason).
 */
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(
    /\/$/,
    '',
  )

  const home: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ]

  try {
    const rows = await db
      .select({ slug: salons.slug, updatedAt: salons.updatedAt })
      .from(salons)
      .where(eq(salons.status, 'active'))
      .orderBy(asc(salons.slug))

    return [
      ...home,
      ...rows.map((salon) => ({
        url: `${base}/salon/${salon.slug}`,
        lastModified: salon.updatedAt,
        changeFrequency: 'daily' as const,
        priority: 0.8,
      })),
    ]
  } catch (error) {
    // A sitemap that 500s is worse than a sitemap with one entry.
    console.error('[sitemap]', error)
    return home
  }
}
