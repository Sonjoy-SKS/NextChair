import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { db } from '@/lib/db'
import { account, session, user, verification } from '@/lib/db/schema'

/**
 * Users live in our own Postgres next to salons and appointments, so a salon
 * owner and their salon are one join apart. Email + password is enough — the
 * shop needs a phone number far more than it needs an OAuth provider.
 */
export const auth = betterAuth({
  appName: 'NextChair',
  secret: process.env.BETTER_AUTH_SECRET || 'dev-only-secret-change-me-in-env-local',
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',

  /**
   * Better Auth rejects a sign-in whose `Origin` is not trusted, which is the
   * CSRF protection doing its job. In local development though, `next dev`
   * prints THREE addresses for the same server — localhost, 127.0.0.1 and the
   * LAN IP — and opening any but the first produced a 403 `INVALID_ORIGIN`
   * that surfaced as "Could not sign you in", i.e. correct credentials with a
   * misleading message.
   *
   * So: loopback and private-range hosts are trusted on any port in dev only.
   * Production still trusts exactly the configured URLs and nothing else.
   */
  trustedOrigins: (request?: Request) => {
    const configured = [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL].filter(
      (value): value is string => Boolean(value),
    )
    if (process.env.NODE_ENV === 'production') return configured

    // Better Auth also calls this outside a request (session cleanup, its own
    // internal fetches), where there is nothing to trust beyond the config.
    const origin = request?.headers?.get('origin') ?? null
    const isLocal =
      origin !== null &&
      /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(
        origin,
      )

    return isLocal ? [...configured, origin] : configured
  },

  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    requireEmailVerification: false,
  },

  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: 'customer',
        // Never settable from the client — the signup route decides this.
        input: false,
      },
      phone: {
        type: 'string',
        required: false,
        input: true,
      },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },

  // NOTE: do NOT set `advanced.database.generateId = false`. That hands id
  // generation to Postgres, but `user`/`session`/`account`/`verification` use
  // `text` primary keys with no DEFAULT (Better Auth owns their shape), so the
  // adapter emits `values (default, …)` and every insert dies on a NOT NULL
  // violation. Letting Better Auth mint the ids is the correct pairing.
})

export type Session = typeof auth.$Infer.Session
export type AuthUser = Session['user']
