import { describe, expect, it } from 'vitest'

/**
 * `lib/db` picks its driver from the shape of `DATABASE_URL` at import time.
 *
 * That decision is worth a test because it is invisible when it goes wrong: a
 * misdetected URL does not throw, it quietly runs the app against the wrong
 * database. The classic failure is a hosted connection string being treated as
 * a directory name — which used to create a folder literally called
 * `postgres://user:pass@host/db`, put the credentials in the filesystem, and
 * serve an empty database that looked merely "unseeded".
 *
 * Importing the module does NOT open a connection (both clients are lazy), so
 * these cases are safe to run without a server.
 */

async function driverFor(url: string | undefined) {
  // `process.env.X = undefined` stores the STRING "undefined" — the variable
  // has to be deleted to be genuinely absent.
  if (url === undefined) delete process.env.DATABASE_URL
  else process.env.DATABASE_URL = url
  // A fresh module registry per case, since DRIVER is resolved once at import.
  const mod = await import(`@/lib/db/index?driver-case=${encodeURIComponent(String(url))}`)
  return mod as { DRIVER: string; DATA_DIR: string; DB_LABEL: string }
}

describe('database driver selection', () => {
  it('treats a postgres:// connection string as Neon', async () => {
    const { DRIVER } = await driverFor('postgres://user:pw@ep-x.aws.neon.tech/neondb')
    expect(DRIVER).toBe('neon')
  })

  it('treats a postgresql:// connection string as Neon', async () => {
    const { DRIVER } = await driverFor('postgresql://user:pw@host/db?sslmode=require')
    expect(DRIVER).toBe('neon')
  })

  it('treats a relative directory path as PGlite', async () => {
    const { DRIVER, DATA_DIR } = await driverFor('.data/nextchair')
    expect(DRIVER).toBe('pglite')
    expect(DATA_DIR).toBe('.data/nextchair')
  })

  it('treats a memory:// url as PGlite, not as a remote server', async () => {
    const { DRIVER } = await driverFor('memory://something')
    expect(DRIVER).toBe('pglite')
  })

  it('defaults to the local data directory when DATABASE_URL is unset', async () => {
    const { DRIVER, DATA_DIR } = await driverFor(undefined)
    expect(DRIVER).toBe('pglite')
    expect(DATA_DIR).toBe('.data/nextchair')
  })

  it('never puts the password in the loggable label', async () => {
    const { DB_LABEL } = await driverFor(
      'postgres://someone:sup3rs3cret@ep-cool-lab.aws.neon.tech/neondb?sslmode=require',
    )
    expect(DB_LABEL).not.toContain('sup3rs3cret')
    expect(DB_LABEL).not.toContain('someone')
    expect(DB_LABEL).toContain('ep-cool-lab.aws.neon.tech')
  })
})
