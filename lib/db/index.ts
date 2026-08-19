import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { cube } from '@electric-sql/pglite/contrib/cube'
import { earthdistance } from '@electric-sql/pglite/contrib/earthdistance'
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite'
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless'
import { Pool, neonConfig } from '@neondatabase/serverless'
import ws from 'ws'
import * as schema from './schema'

/**
 * One app, two database drivers, chosen by the shape of `DATABASE_URL`.
 *
 *   DATABASE_URL=".data/nextchair"        → PGlite   (local development)
 *   DATABASE_URL="postgres://…"           → Neon     (Vercel, or any host)
 *
 * **PGlite** is real PostgreSQL 18 compiled to WASM, running in-process. It is
 * what makes `npm run setup && npm run dev` work with no account, no container
 * and no connection string. It cannot be deployed to Vercel: it stores the
 * database in a directory, and serverless functions have a read-only filesystem
 * that is discarded between invocations.
 *
 * **Neon** is the deploy target. Note the driver choice — `neon-serverless`
 * (WebSocket) rather than `neon-http`. That is not a preference:
 * `createBooking` and `addWalkIn` both open a transaction and take
 * `pg_advisory_xact_lock` inside it to serialise serial-number assignment, and
 * the HTTP driver cannot do interactive transactions at all. Using it would
 * break booking under concurrency in exactly the way the advisory lock exists
 * to prevent — and it would break silently, under load, in production.
 *
 * Both drivers give us the two things the app is actually built on:
 *
 *   • `btree_gist`   → the partial EXCLUDE constraint that makes double-booking
 *                      impossible, raising a genuine `23P01` when it fires.
 *   • `cube` +       → real spherical distance for the nearby search, standing in
 *     `earthdistance`  for PostGIS (which neither PGlite nor Neon ships).
 *
 * ⚠ PGlite is single-process. Stop `npm run dev` before `npm run seed`, or the
 *   second process will fail to take the lock on the data directory.
 */

const RAW_URL = process.env.DATABASE_URL?.trim() || '.data/nextchair'

export type DbDriver = 'pglite' | 'neon'

/**
 * A connection string means a real server; anything else is a directory path.
 *
 * The alternative — an explicit `DB_DRIVER` env var — is one more thing to set
 * correctly and one more way for the two settings to disagree. The URL already
 * says unambiguously which kind of database it names.
 */
export const DRIVER: DbDriver = /^postgres(ql)?:\/\//i.test(RAW_URL) ? 'neon' : 'pglite'

/** The directory PGlite uses. Meaningless when `DRIVER === 'neon'`. */
export const DATA_DIR = DRIVER === 'pglite' ? RAW_URL : ''

/** Human-readable, and safe to log — the password is stripped. */
export const DB_LABEL: string = (() => {
  if (DRIVER === 'pglite') return `pglite:${DATA_DIR}`
  try {
    const url = new URL(RAW_URL)
    return `neon:${url.host}${url.pathname}`
  } catch {
    return 'neon:<unparseable url>'
  }
})()

if (DRIVER === 'neon' && !RAW_URL.includes('sslmode=')) {
  // Neon requires TLS. Missing it fails with a confusing handshake error rather
  // than "you forgot sslmode", so say so once at startup.
  console.warn(
    '[db] DATABASE_URL has no sslmode parameter. Neon requires TLS — ' +
      'append ?sslmode=require if the connection fails.',
  )
}

const EXTENSIONS = { btree_gist, cube, earthdistance }

/**
 * The type everything else sees.
 *
 * Both drivers produce a drizzle instance with the same query API — `select`,
 * `insert`, `transaction`, `execute` are identical in shape. They differ only in
 * the wrapper `execute()` returns, and this codebase never reads that value:
 * all three `execute()` call sites take an advisory lock and discard the result
 * (booking.ts:149, booking.ts:257, queue.ts:425). So one nominal type serves
 * both, and the single cast below is the whole cost of supporting two drivers.
 */
type Database = PgliteDatabase<typeof schema>

// Next.js dev reloads this module on every edit; without the global we would
// open a new client per reload and either deadlock on PGlite's lock file or
// leak a Neon pool per hot update.
const globalForDb = globalThis as unknown as {
  __ncPglite?: PGlite
  __ncPool?: Pool
  __ncDb?: Database
}

function getPglite(): PGlite {
  if (!globalForDb.__ncPglite) {
    // PGlite creates its own data directory but not the parents of it.
    if (!DATA_DIR.startsWith('memory://')) {
      mkdirSync(dirname(DATA_DIR), { recursive: true })
    }
    globalForDb.__ncPglite = new PGlite(DATA_DIR, { extensions: EXTENSIONS })
  }
  return globalForDb.__ncPglite
}

function getPool(): Pool {
  if (!globalForDb.__ncPool) {
    // The driver needs a WebSocket implementation. Node 22+ ships a global one;
    // older runtimes do not, so `ws` fills in. Assigning unconditionally would
    // override a perfectly good native implementation for no reason.
    if (typeof globalThis.WebSocket === 'undefined') {
      neonConfig.webSocketConstructor = ws
    }
    globalForDb.__ncPool = new Pool({ connectionString: RAW_URL })
  }
  return globalForDb.__ncPool
}

export function getDb(): Database {
  if (!globalForDb.__ncDb) {
    globalForDb.__ncDb =
      DRIVER === 'neon'
        ? (drizzleNeon(getPool(), { schema, casing: 'snake_case' }) as unknown as Database)
        : drizzlePglite(getPglite(), { schema, casing: 'snake_case' })
  }
  return globalForDb.__ncDb
}

/**
 * The handle everything else imports.
 *
 * A lazy proxy, not an eager instance. Importing this module must NOT open the
 * database: `next build` imports every route to collect metadata, and a build
 * that grabbed the PGlite lock would fight a running dev server — or, on Vercel,
 * try to open a pool during the build step where `DATABASE_URL` may not even be
 * present. The client is created on first property access instead, which is the
 * first time somebody actually runs a query.
 */
function lazyProxy<T extends object>(resolve: () => T): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const real = resolve()
      const value = Reflect.get(real, prop) as unknown
      // Bind so `this` is the real instance — drizzle, PGlite and pg all use
      // private class fields, which throw if `this` is the proxy.
      return typeof value === 'function' ? value.bind(real) : value
    },
    has: (_target, prop) => prop in resolve(),
  })
}

export const db: Database = lazyProxy(getDb)

/**
 * The raw PGlite handle. **Local and test only.**
 *
 * The integration tests drive the real database directly — applying the SQL
 * bookends, then asserting that `23P01` actually fires — which needs PGlite's
 * own `exec`/`query`/`close` rather than drizzle's query builder. Application
 * code must never import this: it does not exist under Neon, and reaching for
 * it is how a driver-specific call ends up on a deploy path.
 */
export const client: PGlite = lazyProxy(() => {
  if (DRIVER === 'neon') {
    throw new Error(
      'lib/db `client` is the raw PGlite handle and exists only for local ' +
        'development and tests. Under Neon use `db`, or `execScript`/`queryRows` ' +
        'for raw SQL.',
    )
  }
  return getPglite()
})

/* ────────────────────────────────────────────────────────────────────────
   Driver-agnostic plumbing for the migration runner.

   `lib/db/migrate.ts` used to call PGlite's own `exec`/`query`/`close`. Those
   do not exist on a pg Pool, so the three operations it needs are exposed here
   once and the runner stays driver-blind.
   ──────────────────────────────────────────────────────────────────────── */

/** Runs a multi-statement SQL script. Both drivers accept `;`-separated input. */
export async function execScript(sql: string): Promise<void> {
  if (DRIVER === 'neon') {
    await getPool().query(sql)
    return
  }
  await getPglite().exec(sql)
}

export async function queryRows<T extends Record<string, unknown>>(
  sql: string,
): Promise<T[]> {
  if (DRIVER === 'neon') {
    const result = await getPool().query(sql)
    return result.rows as T[]
  }
  const result = await getPglite().query<T>(sql)
  return result.rows
}

/** Releases the connection so a CLI script can exit instead of hanging. */
export async function closeDb(): Promise<void> {
  if (globalForDb.__ncPool) {
    await globalForDb.__ncPool.end()
    globalForDb.__ncPool = undefined
  }
  if (globalForDb.__ncPglite) {
    await globalForDb.__ncPglite.close()
    globalForDb.__ncPglite = undefined
  }
  globalForDb.__ncDb = undefined
}

/** An isolated in-memory database — used by the integration tests. */
export function createMemoryDb() {
  const memClient = new PGlite({ extensions: EXTENSIONS })
  return {
    client: memClient,
    db: drizzlePglite(memClient, { schema, casing: 'snake_case' }),
  }
}

export * from './schema'
