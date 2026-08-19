import { describe, expect, it } from 'vitest'
import { distanceMeters, formatDistance, isValidLatLng } from '@/lib/utils/geo'
import { WALK_SPEED_M_PER_MIN } from '@/lib/availability/constants'

/*
 * Coordinate order is the single biggest source of silent bugs in any geo
 * feature: swap lat and lng in Dhaka and you land in the Indian Ocean without
 * an error message. These are the anchor points.
 */

const DHAKA = { lat: 23.8103, lng: 90.4125 }
const CHITTAGONG = { lat: 22.3569, lng: 91.7832 }
const GULSHAN = { lat: 23.7925, lng: 90.4078 }

describe('distanceMeters', () => {
  it('is ~0 m from a point to itself', () => {
    expect(distanceMeters(DHAKA, DHAKA)).toBeLessThan(1)
  })

  it('is ~214 km from Dhaka to Chittagong', () => {
    /*
     * ⚠ THE BLUEPRINT IS WRONG ABOUT THIS NUMBER. §7 says "≈ 250 km (±10 km)".
     * The true great-circle distance between (23.8103, 90.4125) and
     * (22.3569, 91.7832) is ~214 km — confirmed against Postgres
     * `earth_distance()`, which is what the nearby query actually uses. 250 km
     * is roughly the ROAD distance. The code is right; the doc is not, and
     * "fixing" the haversine to produce 250 would break every radius search.
     */
    const d = distanceMeters(DHAKA, CHITTAGONG)
    expect(d).toBeGreaterThan(209_000)
    expect(d).toBeLessThan(219_000)
  })

  it('is symmetric', () => {
    expect(distanceMeters(DHAKA, CHITTAGONG)).toBeCloseTo(
      distanceMeters(CHITTAGONG, DHAKA),
      6,
    )
  })

  it('catches a swapped lat/lng, which is what makes this test worth writing', () => {
    const swapped = { lat: DHAKA.lng, lng: DHAKA.lat }
    // Same numbers, wrong order → thousands of kilometres away.
    expect(distanceMeters(DHAKA, swapped)).toBeGreaterThan(1_000_000)
  })

  it('measures a short in-city hop in metres, not kilometres', () => {
    const d = distanceMeters(DHAKA, GULSHAN)
    expect(d).toBeGreaterThan(1_500)
    expect(d).toBeLessThan(2_500)
  })
})

describe('formatDistance', () => {
  it('uses metres below 1 km and one decimal km above', () => {
    expect(formatDistance(240)).toBe('250 m')
    expect(formatDistance(1_500)).toBe('1.5 km')
    expect(formatDistance(12_340)).toBe('12.3 km')
  })

  it('never renders a sub-kilometre distance as "0.2 km"', () => {
    expect(formatDistance(200)).not.toContain('km')
  })
})

describe('isValidLatLng', () => {
  it('rejects out-of-range and non-finite pins', () => {
    expect(isValidLatLng(DHAKA)).toBe(true)
    expect(isValidLatLng({ lat: 91, lng: 0 })).toBe(false)
    expect(isValidLatLng({ lat: 0, lng: 181 })).toBe(false)
    expect(isValidLatLng({ lat: Number.NaN, lng: 0 })).toBe(false)
    expect(isValidLatLng({ lat: 23.8 })).toBe(false)
  })
})

describe('walking time', () => {
  it('turns the default 3 km radius into a believable walk', () => {
    // ~43 min at 70 m/min. If this ever reads like 4 minutes, the constant or
    // the units are wrong.
    const minutes = 3000 / WALK_SPEED_M_PER_MIN
    expect(minutes).toBeGreaterThan(35)
    expect(minutes).toBeLessThan(50)
  })
})
