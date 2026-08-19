# CLAUDE.md

> The rules a coding agent must follow in this repo. `docs/02-CLAUDE.md` is the original
> template this grew from — kept for provenance only. **This file wins.**
>
> New here and just want it running? `docs/SETUP.md`. Deploying? `docs/DEPLOY.md`.

## What this is

NextChair — a live salon wait-time board and booking app for Bangladesh. Customers see which
salons near them have a free chair right now and book or join a queue. Owners manage services,
prices, hours, chairs, and tap `Start` / `Done` as they work.

Read `docs/00-BLUEPRINT.md` for architecture and business logic, and
**`docs/01-DESIGN-SYSTEM-V2.md`** before writing any UI. If this file and the blueprint disagree,
the blueprint wins for logic and the design system wins for UI.

> **Two supersessions you must know before writing code:**
> - **UI:** `docs/01-DESIGN-SYSTEM-V2.md` replaces `01-DESIGN-SYSTEM.md` §2–§4 and §6. The old
>   austerity rules (six colours, one animation, no decoration) are retired. v1's §5 screen
>   layouts, §7 copy rules and §8–§9 quality floor still bind.
> - **Database:** there is **no PostGIS** — geo is `cube` + `earthdistance`. The app runs on
>   **two drivers, chosen by the shape of `DATABASE_URL`**: a folder path selects PGlite
>   (embedded, local), a `postgresql://` URL selects Neon (deployment). Write SQL that works on
>   both; anything PostGIS-only is off the table. See the superseded-sections table at the top of
>   `docs/00-BLUEPRINT.md`.

## Stack

Next.js 16 App Router · React 19 · TypeScript strict · Tailwind v4 (no config file, tokens in
`app/globals.css` under `@theme`) · shadcn/ui · Drizzle ORM · Postgres — PGlite locally, Neon in
production — with `cube` + `earthdistance` + `btree_gist` · Better Auth · Zod · TanStack Query
(polling screens only) · Leaflet via `react-leaflet` · Vitest · deployed on Vercel.

The Neon driver is **`neon-serverless` (WebSocket), not `neon-http`**: booking and walk-in
creation take `pg_advisory_xact_lock` inside a transaction, and the HTTP driver cannot do
interactive transactions at all. Do not "simplify" it to `neon-http`.

## Commands

```bash
npm run dev                # next dev
npm run build              # must pass with zero TS and zero ESLint errors before any commit
npm run lint
npm run typecheck          # tsc --noEmit
npm run test               # vitest run
npm run db:generate        # drizzle-kit generate
npm run db:migrate         # tsx lib/db/migrate.ts — NOT drizzle-kit migrate. The custom runner
                           # applies the raw-SQL bookends (000_extensions, 999_constraints)
                           # around the generated DDL; drizzle-kit cannot do that.
npm run db:reset           # wipe .data, migrate, seed
npm run setup              # migrate + seed
npm run db:studio          # drizzle-kit studio
npm run seed               # tsx lib/db/seed.ts

npm run setup:remote       # same as setup, but ignores .env.local so the only DATABASE_URL
npm run db:migrate:remote  # in play is the one exported in your shell. Use these when
npm run seed:remote        # pointing at Neon. See docs/DEPLOY.md §3.
```

**PGlite is single-process.** Stop `npm run dev` before `npm run seed` or `npm run db:reset`, or
the second process cannot take the lock on `.data/`.

## Non-negotiable rules

**Data & correctness**

1. Money is `int` minor units (`priceMinor`, BDT paisa). Never a float, never a formatted string
   in the DB. Format only at the edge via `lib/utils/money.ts`.
2. All timestamps are `timestamptz` in UTC. Salon-local reasoning uses `salon.timezone` with
   `date-fns-tz`. Opening hours are `time` + weekday, never timestamps.
3. **Never call `new Date()` inside `lib/availability/*`.** Every function takes `now: Date`.
   This is what makes the engine testable.
4. `ll_to_earth(lat, lng)` — **latitude first**. This is the *opposite* of the PostGIS
   `ST_MakePoint(lng, lat)` the blueprint specifies, and getting it backwards puts every Dhaka
   salon in the Indian Ocean, silently. `salons` stores two plain `double precision` columns;
   everywhere above the SQL line a point is `{ lat, lng }`, and only the `ll_to_earth` /
   `earth_box` calls in `lib/availability/nearby.ts` take the pair positionally. Comment every
   site that touches this.
5. Never hard-delete a `service`. Set `isActive = false`. Same for `staff`.
6. `appointment_items` stores name/price/duration **snapshots**. A later price edit must not
   rewrite history.
7. Recompute duration and total price **server-side from the DB** inside the transaction. A
   client-supplied price is a free haircut.
8. Postgres error `23P01` (exclusion violation) is expected traffic. Catch it, return
   `{ ok: false, code: 'SLOT_TAKEN' }`. Never let it reach the user as a 500.
9. Status transitions go through one `assertTransition(from, to, actor)` function. No ad-hoc
   status writes anywhere else.

**Auth**

10. Every owner Server Action begins with `await requireSalonOwner(input.salonId)`. Every
    customer action begins with `await requireUser()`. `middleware.ts` is a convenience, not a
    security boundary.
11. Never read a role, `userId`, or `salonId` from client input for authorisation. Take them
    from the session or verify ownership against the DB.

**Next.js**

12. Mutations are Server Actions. Reads are Server Components. A Route Handler exists only when
    the client must trigger the read itself (geolocation, polling, client-side date change).
    Don't build both paths for the same read.
13. Every Server Action: `'use server'`, Zod-parse the input, return a discriminated result
    (`{ ok: true, ... } | { ok: false, code, message }`) — never throw for expected failures.
14. `revalidatePath` / `revalidateTag` after every successful mutation.
15. Anything touching `window` (Leaflet, geolocation) is `dynamic(..., { ssr: false })` or lives
    behind a `useEffect`.
16. `export const dynamic = 'force-dynamic'` on the live/nearby route handlers. Live data must
    never be cached.

**UI**

17. Tokens from `@theme` only. No raw hex in JSX, no `#fff`, no `oklch()` literal, no arbitrary
    `text-[13px]` when a scale class exists. The palette is closed: if you need a colour that is
    not a token, the answer is a new token, not a literal. `violet`/`orchid` exist **only** inside
    gradients and glows — a flat violet fill is a bug.
18. Every screen ships four states: loading skeleton, empty, error, and the stale/offline case.
    Not one of them is a `<div>Loading...</div>`.
19. No `outline: none` without a visible replacement. Tap targets 44px customer / 56px owner /
    64px on the today board.
20. All user-facing strings come from `lib/i18n/en.ts`. No hardcoded English in JSX, even in
    phase 0.
21. Motion comes from `@/components/motion` — never import `motion/react` in a feature component
    and never hand-roll `prefers-reduced-motion`; every primitive already checks it. Animate
    transform and opacity only (`<Collapse>` is the one sanctioned exception). The now-serving
    numeral flip is still the emotional peak — nothing may be more dramatic than it.

**Repo hygiene**

22. Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). One phase = one PR-sized
    branch, even when working solo.
23. `.env.local` is never committed. `.env.example` lists every key with empty values.
24. Do not run migrations during `next build`. Migrations are a deliberate command.
25. No new dependency without a one-line justification in the commit message. Prefer 20 lines of
    our own code over a package that does one thing.

## How to work

- **Plan, then build.** For any task bigger than one file, write the file list and the approach
  first, then implement.
- **After each phase in `docs/03-BUILD-ORDER.md`:** run `npm run typecheck && npm run lint &&
  npm run test && npm run build`. All four green before moving on. Don't accumulate broken state.
- **Write the availability tests before or alongside the engine**, using the cases listed in
  blueprint §7. If a test is hard to write, the function is taking a dependency it shouldn't.
- **Ask before improvising** on: schema changes, a new dependency, a new route group, or anything
  that changes the design direction. Everything else, just build it.
- **Don't stub silently.** If something is left unimplemented, `// TODO(phase-4): …` with a real
  note, and mention it in the summary.
- **Say when the blueprint is wrong.** If a spec here can't work — a constraint that won't apply,
  an API that changed, an algorithm with a hole — stop and say so instead of writing something
  that only looks like it follows the spec.

## Definition of done, per feature

- [ ] `typecheck`, `lint`, `test`, `build` all pass
- [ ] Works at 360px wide
- [ ] Loading, empty, error, and stale states exist
- [ ] Server-side authorisation on every mutation
- [ ] No hardcoded strings, no raw hex, no `any`
- [ ] Manually walked through as both a customer and an owner
