import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator'
import { migrate as migrateNeon } from 'drizzle-orm/neon-serverless/migrator'
import { closeDb, db, DB_LABEL, DRIVER, execScript, queryRows } from './index'

/**
 * The migration runner.
 *
 * This is deliberately NOT `drizzle-kit migrate`. drizzle-kit can apply the
 * generated table DDL, but it cannot apply the raw-SQL bookends this schema
 * depends on — the extensions that must exist BEFORE the tables, and the
 * EXCLUDE constraint and functional geo index that must be added AFTER them.
 * Ordering those three phases is the whole job.
 *
 * Driver-agnostic: works against PGlite locally and Neon in deployment. Never
 * run it during `next build` — migrations are a deliberate command.
 */

const SQL_DIR = join(process.cwd(), 'lib', 'db', 'sql')
const MIGRATIONS_DIR = join(process.cwd(), 'lib', 'db', 'migrations')

/** Applies every `.sql` file in lib/db/sql/ whose name starts with `prefix`. */
async function applyRawSql(prefix: string): Promise<string[]> {
  const files = (await readdir(SQL_DIR)).filter(
    (f) => f.endsWith('.sql') && f.startsWith(prefix),
  )
  files.sort()
  for (const file of files) {
    const sql = await readFile(join(SQL_DIR, file), 'utf8')
    await execScript(sql)
  }
  return files
}

export async function runMigrations(): Promise<void> {
  console.log(`▸ database: ${DB_LABEL}`)

  // 1. Extensions first — the exclusion constraint cannot exist without btree_gist.
  const extensions = await applyRawSql('000')
  console.log(`  ✓ extensions   ${extensions.join(', ')}`)

  // 2. The generated table DDL.
  if (DRIVER === 'neon') {
    await migrateNeon(db as never, { migrationsFolder: MIGRATIONS_DIR })
  } else {
    await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR })
  }
  console.log('  ✓ tables       lib/db/migrations')

  // 3. Everything drizzle-kit cannot generate: the EXCLUDE constraint, the geo
  //    index, the check constraints. Idempotent, so re-running is safe.
  const constraints = await applyRawSql('999')
  console.log(`  ✓ constraints  ${constraints.join(', ')}`)

  // The one thing worth failing the deploy over. Without this constraint the
  // app looks fine and silently double-books chairs under concurrency.
  const rows = await queryRows<{ conname: string }>(
    `SELECT conname FROM pg_constraint WHERE conname = 'appointments_no_overlap'`,
  )
  if (rows.length === 0) {
    throw new Error(
      'appointments_no_overlap is missing. Without it nothing prevents double-booking.',
    )
  }
  console.log('  ✓ verified     appointments_no_overlap is present')
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('lib/db/migrate.ts')

if (isDirectRun) {
  runMigrations()
    .then(async () => {
      console.log('\nMigrations complete.')
      await closeDb()
      process.exit(0)
    })
    .catch(async (error) => {
      console.error('\nMigration failed:', error)
      await closeDb().catch(() => {})
      process.exit(1)
    })
}
