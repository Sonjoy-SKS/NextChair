import { defineConfig } from 'drizzle-kit'

/**
 * `drizzle-kit generate` turns lib/db/schema.ts into SQL. The extension and
 * constraint SQL it cannot generate lives in lib/db/sql/ and is applied around
 * the generated migrations by lib/db/migrate.ts.
 *
 * Migrations are never run during `next build` — they are a deliberate command.
 */
export default defineConfig({
  dialect: 'postgresql',
  driver: 'pglite',
  schema: './lib/db/schema.ts',
  out: './lib/db/migrations',
  casing: 'snake_case',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '.data/nextchair',
  },
  verbose: true,
  strict: false,
})
