import { NextResponse } from 'next/server'
import { z } from 'zod'
import { findNearbySalons } from '@/lib/availability/nearby'
import {
  DEFAULT_RADIUS_M,
  MAX_RADIUS_M,
  MIN_RADIUS_M,
} from '@/lib/availability/constants'

/**
 * GET /api/salons/nearby?lat=&lng=&radius=&sort=
 *
 * Reads are Server Components; a Route Handler exists ONLY where the client has
 * to trigger the read itself (blueprint §3). This is that case twice over: the
 * coordinates come from the browser's geolocation, and the board re-reads every
 * 20 s. There is no second read path for this data.
 *
 * `force-dynamic` because a cached wait time is a wrong wait time.
 */
export const dynamic = 'force-dynamic'

const numeric = z
  .string()
  .trim()
  .min(1)
  .transform((value) => Number(value))
  .refine((value) => Number.isFinite(value), 'must be a number')

const QuerySchema = z.object({
  lat: numeric.refine((v) => v >= -90 && v <= 90, 'lat must be between -90 and 90'),
  lng: numeric.refine((v) => v >= -180 && v <= 180, 'lng must be between -180 and 180'),
  radius: numeric.refine((v) => v > 0, 'radius must be a positive number of metres').optional(),
  sort: z.enum(['soonest', 'nearest', 'cheapest']).optional(),
})

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export async function GET(request: Request): Promise<NextResponse> {
  const params = new URL(request.url).searchParams

  const parsed = QuerySchema.safeParse({
    lat: params.get('lat') ?? undefined,
    lng: params.get('lng') ?? undefined,
    radius: params.get('radius') ?? undefined,
    sort: params.get('sort') ?? undefined,
  })

  // A real message naming the parameter, never a stack trace: the only reader of
  // this branch is whoever is fixing the call.
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          'Nearby needs lat and lng as numbers, an optional radius in metres, and sort of soonest, nearest or cheapest.',
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || '(query)',
          message: issue.message,
        })),
      },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    )
  }

  const { lat, lng } = parsed.data
  const radiusM = clamp(parsed.data.radius ?? DEFAULT_RADIUS_M, MIN_RADIUS_M, MAX_RADIUS_M)
  const sort = parsed.data.sort ?? 'soonest'

  try {
    // One `now` for the query and the response, so the list and its timestamp
    // describe the same instant.
    const now = new Date()
    const salons = await findNearbySalons({ lat, lng, radiusM, sort, now })

    return NextResponse.json(
      { salons, generatedAt: now.toISOString() },
      { headers: { 'cache-control': 'no-store' } },
    )
  } catch (error) {
    console.error('[api/salons/nearby]', error)
    return NextResponse.json(
      { error: 'Could not load salons right now.' },
      { status: 500, headers: { 'cache-control': 'no-store' } },
    )
  }
}
