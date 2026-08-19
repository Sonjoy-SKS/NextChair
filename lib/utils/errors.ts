import type { MessageKey } from '@/lib/i18n'

/**
 * Every Server Action returns this. Expected failures are values, not throws
 * (CLAUDE.md rule 13) — a thrown error means a genuine bug, and only then does
 * the error boundary get to show its face.
 */
export type ActionOk<T> = { ok: true } & T
export type ActionErr = {
  ok: false
  code: ErrorCode
  /** A dictionary key, so the client renders it in the reader's language. */
  message: MessageKey
  /** Field-level messages for form errors, keyed by field name. */
  fields?: Record<string, MessageKey>
}
export type ActionResult<T = Record<string, never>> = ActionOk<T> | ActionErr

export type ErrorCode =
  | 'UNAUTHORISED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'SLOT_TAKEN'
  | 'CONFLICT'
  | 'ILLEGAL_TRANSITION'
  | 'RATE_LIMITED'
  | 'TOO_LATE'
  | 'CLOSED'
  | 'NOT_ACTIVE'
  | 'INCOMPLETE'
  | 'SERVER'

export function ok<T extends object>(payload: T): ActionOk<T>
export function ok(): ActionOk<Record<string, never>>
export function ok<T extends object>(payload?: T) {
  return { ok: true as const, ...(payload ?? {}) }
}

export function fail(
  code: ErrorCode,
  message: MessageKey,
  fields?: Record<string, MessageKey>,
): ActionErr {
  return { ok: false, code, message, ...(fields ? { fields } : {}) }
}

const DEFAULT_MESSAGE: Record<ErrorCode, MessageKey> = {
  UNAUTHORISED: 'err.unauthorised',
  FORBIDDEN: 'err.forbidden',
  NOT_FOUND: 'err.notFound',
  VALIDATION: 'err.validation',
  SLOT_TAKEN: 'book.slotTaken',
  CONFLICT: 'err.conflict',
  ILLEGAL_TRANSITION: 'owner.illegalTransition',
  RATE_LIMITED: 'err.rateLimited',
  TOO_LATE: 'ticket.cancelTooLate',
  CLOSED: 'book.closed',
  NOT_ACTIVE: 'book.notActive',
  INCOMPLETE: 'pub.incomplete',
  SERVER: 'err.generic',
}

export function failWith(code: ErrorCode): ActionErr {
  return fail(code, DEFAULT_MESSAGE[code])
}

/**
 * Postgres `23P01` — exclusion_violation. This is EXPECTED TRAFFIC on the
 * booking path, not a crash: two people reached for the same chair and the
 * database picked one. Blueprint §11.5.
 */
export const PG_EXCLUSION_VIOLATION = '23P01'
export const PG_UNIQUE_VIOLATION = '23505'

function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const direct = (error as { code?: unknown }).code
  if (typeof direct === 'string') return direct
  const cause = (error as { cause?: unknown }).cause
  if (cause && cause !== error) return pgCode(cause)
  return undefined
}

export function isExclusionViolation(error: unknown): boolean {
  if (pgCode(error) === PG_EXCLUSION_VIOLATION) return true
  // PGlite surfaces the code on the message for some transaction paths.
  return error instanceof Error && error.message.includes('exclusion constraint')
}

export function isUniqueViolation(error: unknown): boolean {
  if (pgCode(error) === PG_UNIQUE_VIOLATION) return true
  return error instanceof Error && error.message.includes('duplicate key value')
}

/**
 * Thrown by the guards in lib/auth/guards.ts. Server Actions let it bubble to
 * their own try/catch, where `toActionError` turns it into a 403-shaped result
 * instead of a redirect — actions return values, pages redirect.
 */
export class AuthzError extends Error {
  constructor(
    readonly code: Extract<ErrorCode, 'UNAUTHORISED' | 'FORBIDDEN' | 'NOT_FOUND'>,
  ) {
    super(code)
    this.name = 'AuthzError'
  }
}

/** Never let an unexpected throw reach the user as a stack trace. */
export function toActionError(error: unknown): ActionErr {
  if (error instanceof AuthzError) return failWith(error.code)
  // Matched by name rather than instanceof: lib/actions/status.ts imports this
  // module, so importing it back would be a cycle.
  if (error instanceof Error && error.name === 'IllegalTransitionError') {
    return failWith('ILLEGAL_TRANSITION')
  }
  if (isExclusionViolation(error)) return failWith('SLOT_TAKEN')
  if (isUniqueViolation(error)) return failWith('CONFLICT')
  console.error('[action]', error)
  return failWith('SERVER')
}
