# CLAUDE.md

> Copy this file to the repository root as `CLAUDE.md`. Keep `docs/00-BLUEPRINT.md`,
> `docs/01-DESIGN-SYSTEM.md` and `docs/03-BUILD-ORDER.md` alongside it.

## What this is

NextChair — a live salon wait-time board and booking app for Bangladesh. Customers see which
salons near them have a free chair right now and book or join a queue. Owners manage services,
prices, hours, chairs, and tap `Start` / `Done` as they work.

Read `docs/00-BLUEPRINT.md` for architecture and business logic, and
`docs/01-DESIGN-SYSTEM.md` before writing any UI. If this file and the blueprint disagree, the
blueprint wins for logic and the design system wins for UI.

## Stack

Next.js 16 App Router · React 19 · TypeScript strict · Tailwind v4 (no config file, tokens in
`app/globals.css` under `@theme`) · shadcn/ui · Drizzle ORM · Neon Postgres + PostGIS +
btree_gist · Better Auth · Zod · TanStack Query (polling screens only) · Leaflet via
`react-leaflet` · Vitest · deployed on Vercel.

## Commands

```bash
npm run dev                # next dev
npm run build              # must pass with zero TS and zero ESLint errors before any commit
npm run lint
npm run typecheck          # tsc --noEmit
npm run test               # vitest run
npm run db:generate        # drizzle-kit generate
npm run db:migrate         # drizzle-kit migrate
npm run db:studio          # drizzle-kit studio
npm run seed               # tsx lib/db/seed.ts
```

## Non-negotiable rules

**Data & correctness**

1. Money is `int` minor units (`priceMinor`, BDT paisa). Never a float, never a formatted string
   in the DB. Format only at the edge via `lib/utils/money.ts`.
2. All timestamps are `timestamptz` in UTC. Salon-local reasoning uses `salon.timezone` with
   `date-fns-tz`. Opening hours are `time` + weekday, never timestamps.
3. **Never call `new Date()` inside `lib/availability/*`.** Every function takes `now: Date`.
   This is what makes the engine testable.
4. `ST_MakePoint(lng, lat)` — **longitude first**. Drizzle `geometry(..., { mode: 'xy' })` gives
   `{ x: lng, y: lat }`. Comment every site that touches this.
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

17. Tokens from `@theme` only. No raw hex in JSX, no `#fff`, no arbitrary `text-[13px]` when a
    scale class exists. Six colours total — if a seventh appears, it's a mistake.
18. Every screen ships four states: loading skeleton, empty, error, and the stale/offline case.
    Not one of them is a `<div>Loading...</div>`.
19. No `outline: none` without a visible replacement. Tap targets 44px customer / 56px owner /
    64px on the today board.
20. All user-facing strings come from `lib/i18n/en.ts`. No hardcoded English in JSX, even in
    phase 0.
21. Only one animation exists in this app: the now-serving numeral flip. Don't add scroll
    reveals, staggered entrances, or hover parallax.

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
