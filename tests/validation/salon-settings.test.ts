import { describe, expect, it } from 'vitest'
import {
  updateSalonCoverSchema,
  updateSalonSettingsSchema,
} from '@/lib/validation/salon'

/**
 * Regression: the cover photo must never be able to block a booking rule.
 *
 * The photo used to be a field inside `updateSalonSettings`, sharing that
 * section's single submit. An owner whose cover URL was not on the `next/image`
 * allowlist — a Facebook link, a Drive share, whatever they actually had to
 * hand — could therefore never change auto-confirm, walk-ins, slot step, buffer
 * or lead time again. The form looked fine and simply refused to write, which is
 * indistinguishable from broken.
 *
 * These two schemas being SEPARATE is the fix, so this is where it is pinned.
 */

const SALON_ID = '11111111-2222-4333-8444-555555555555'

const BOOKING_RULES = {
  salonId: SALON_ID,
  autoConfirm: false,
  acceptsWalkins: true,
  slotStepMin: 30 as const,
  bufferMin: 10,
  minLeadMin: 45,
}

describe('booking rules are independent of the cover photo', () => {
  it('accepts booking rules with no cover field at all', () => {
    expect(updateSalonSettingsSchema.safeParse(BOOKING_RULES).success).toBe(true)
  })

  it('accepts booking rules even when a rejected cover url is passed alongside', () => {
    // The extra key is stripped, not fatal. This is the exact payload shape that
    // used to fail: a salon carrying an unservable cover, saving unrelated rules.
    const result = updateSalonSettingsSchema.safeParse({
      ...BOOKING_RULES,
      coverImageUrl: 'https://www.facebook.com/photo/shopfront.jpg',
    })
    expect(result.success).toBe(true)
    // And the cover is not smuggled through into the update either.
    expect(result.success && 'coverImageUrl' in result.data).toBe(false)
  })

  it('still enforces the real booking-rule bounds', () => {
    expect(
      updateSalonSettingsSchema.safeParse({ ...BOOKING_RULES, minLeadMin: 999 }).success,
    ).toBe(false)
    expect(
      updateSalonSettingsSchema.safeParse({ ...BOOKING_RULES, slotStepMin: 20 }).success,
    ).toBe(false)
  })
})

describe('cover photo host allowlist', () => {
  it('accepts an allow-listed host', () => {
    const result = updateSalonCoverSchema.safeParse({
      salonId: SALON_ID,
      coverImageUrl: 'https://images.unsplash.com/photo-123?w=800&q=70',
    })
    expect(result.success).toBe(true)
  })

  it('accepts a Vercel Blob subdomain', () => {
    const result = updateSalonCoverSchema.safeParse({
      salonId: SALON_ID,
      coverImageUrl: 'https://abc123.public.blob.vercel-storage.com/cover.jpg',
    })
    expect(result.success).toBe(true)
  })

  it('rejects a host next/image cannot serve, with a message the owner can act on', () => {
    const result = updateSalonCoverSchema.safeParse({
      salonId: SALON_ID,
      coverImageUrl: 'https://www.facebook.com/photo/shopfront.jpg',
    })
    expect(result.success).toBe(false)
    // Not the generic key — the owner needs to be told it is the HOST that is
    // wrong, otherwise they retype a URL that was never the problem.
    expect(result.success === false && result.error.issues[0]?.message).toBe(
      'set.coverHostInvalid',
    )
  })

  it('rejects plain http, because remotePatterns only allows https', () => {
    expect(
      updateSalonCoverSchema.safeParse({
        salonId: SALON_ID,
        coverImageUrl: 'http://images.unsplash.com/photo-123',
      }).success,
    ).toBe(false)
  })

  it('treats empty and null as "no photo" rather than as an error', () => {
    for (const value of ['', null, undefined]) {
      const result = updateSalonCoverSchema.safeParse({
        salonId: SALON_ID,
        coverImageUrl: value,
      })
      expect(result.success).toBe(true)
      expect(result.success && result.data.coverImageUrl).toBe(null)
    }
  })
})
