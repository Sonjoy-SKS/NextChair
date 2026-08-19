import { describe, expect, it } from 'vitest'
import {
  assertTransition,
  canTransition,
  IllegalTransitionError,
  isTerminal,
} from '@/lib/actions/status'
import type { AppointmentStatus } from '@/lib/db/schema'

/*
 * The status machine (blueprint §6.6). Scattering these checks across route
 * handlers is how a booking ends up completed twice, or started after it was
 * cancelled. An illegal transition is a 409, never a silent no-op.
 */

describe('assertTransition', () => {
  it('allows confirmed → in_progress when the owner taps Start', () => {
    expect(canTransition('confirmed', 'in_progress', 'salon')).toBe(true)
    expect(() => assertTransition('confirmed', 'in_progress', 'salon')).not.toThrow()
  })

  it('rejects completed → in_progress: finished work does not restart', () => {
    expect(canTransition('completed', 'in_progress', 'salon')).toBe(false)
    expect(() => assertTransition('completed', 'in_progress', 'salon')).toThrow(
      IllegalTransitionError,
    )
  })

  it('rejects every move out of a terminal status, for every actor', () => {
    const terminal: AppointmentStatus[] = [
      'completed',
      'cancelled_by_customer',
      'cancelled_by_salon',
      'no_show',
    ]
    const all: AppointmentStatus[] = [
      'pending',
      'confirmed',
      'in_progress',
      'completed',
      'cancelled_by_customer',
      'cancelled_by_salon',
      'no_show',
    ]
    for (const from of terminal) {
      expect(isTerminal(from)).toBe(true)
      for (const to of all) {
        for (const actor of ['customer', 'salon', 'system'] as const) {
          expect(canTransition(from, to, actor), `${from} → ${to} by ${actor}`).toBe(false)
        }
      }
    }
  })

  it('lets the actor matter: a customer cannot start a cut, a salon cannot cancel as the customer', () => {
    expect(canTransition('confirmed', 'in_progress', 'customer')).toBe(false)
    expect(canTransition('confirmed', 'cancelled_by_customer', 'customer')).toBe(true)
    expect(canTransition('confirmed', 'cancelled_by_customer', 'salon')).toBe(false)
  })

  it('permits exactly the three transitions lazy housekeeping performs as system', () => {
    // These are the ones lib/availability/housekeeping.ts asserts before its
    // bulk UPDATEs. If the machine ever stops allowing them, housekeeping
    // throws at the assertion instead of silently writing an illegal status.
    expect(canTransition('in_progress', 'completed', 'system')).toBe(true)
    expect(canTransition('pending', 'cancelled_by_salon', 'system')).toBe(true)
    expect(canTransition('confirmed', 'no_show', 'system')).toBe(true)
  })

  it('does not let the system invent transitions it was not given', () => {
    expect(canTransition('pending', 'confirmed', 'system')).toBe(false)
    expect(canTransition('confirmed', 'in_progress', 'system')).toBe(false)
    expect(canTransition('confirmed', 'completed', 'system')).toBe(false)
  })

  it('carries the failed transition on the error, so the 409 can explain itself', () => {
    try {
      assertTransition('completed', 'in_progress', 'salon')
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(IllegalTransitionError)
      const illegal = error as IllegalTransitionError
      expect(illegal.from).toBe('completed')
      expect(illegal.to).toBe('in_progress')
      expect(illegal.actor).toBe('salon')
      expect(illegal.name).toBe('IllegalTransitionError')
    }
  })
})
