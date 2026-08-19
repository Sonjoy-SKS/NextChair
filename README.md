# NextChair

**A live salon wait-time board for Bangladesh.** Customers see which salons near them have a free
chair *right now* and how long until they walk out. Owners tap two buttons — `Start` and `Done` —
and every customer's number updates within 20 seconds.

The Bangla word the product is really about is **সিরিয়াল** — *your turn*.

- **Run it in five minutes:** [`docs/SETUP.md`](docs/SETUP.md)
- **Put it on the internet:** [`docs/DEPLOY.md`](docs/DEPLOY.md)
- **Why the code is shaped this way:** [`docs/00-BLUEPRINT.md`](docs/00-BLUEPRINT.md)
- **Before you touch any UI:** [`docs/01-DESIGN-SYSTEM-V2.md`](docs/01-DESIGN-SYSTEM-V2.md)

---

## The problem

At a salon, the customer's real question is not *"can I book a 4pm slot?"* — it is:

> **"Where can I sit in a chair soonest, and how long until I walk out?"**

Existing salon software (Fresha, Booksy, Vagaro, Zenoti) solves *appointments*. It mostly does not
solve *walk-in queues*, and the two streams fight each other: an appointment gets buried while three
walk-ins are waiting.

So the thesis is: **NextChair is a live wait-time board first, and a booking app second.**

Two consequences drive every decision in the codebase:

1. The customer's default screen is **not a map and not a salon directory**. It is a list of nearby
   salons sorted by *time until you are done* (travel + wait), each with one enormous number.
2. Live data is only true if the owner touches the app during the day. So the owner's primary screen
   is a **two-button board**, dark and high-contrast, usable one-handed while holding scissors. If
   the owner will not tap those buttons, the product is dead.

---

## The one thing to look at

Everything else is scaffolding for this loop. It takes two minutes and two browsers.

1. Log in as the **customer** (`customer@demo.test` / `demo1234`). You land on `/home` — the wait
   board, sorted by *soonest*, not by name.
2. Open a salon, pick services, book a time. You get a **serial number** on `/serial/[id]`.
   Leave that tab open.
3. In another browser, log in as the **owner** (`owner@demo.test` / `demo1234`) and open
   `/dashboard/today` — the dark board.
4. Tap `Start`, then `Done`.
5. **Within 20 seconds**, without a refresh, the customer's ticket flips its `NOW SERVING` numeral,
   the wait drops, and `/home` re-ranks.

That is the product. Everything in `lib/availability/` exists to make that number true, and
`tests/integration/live-loop.test.ts` asserts exactly this loop against a real database.

---

## The one piece of code worth reading

`appointments` carries a partial exclusion constraint
([`lib/db/sql/999_constraints.sql`](lib/db/sql/999_constraints.sql)):

```sql
ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'in_progress'));
```

This is the **only** thing that actually prevents double-booking. An application-level
"is this slot free?" check is a race condition with extra steps: two requests can both read *free*
before either writes. The app-level check stays, but only so the error message is nice — the
database is the authority.

Two consequences fall out of it for free:

- The partial `WHERE` means a **cancelled appointment releases its slot** for someone else.
- A walk-in is just an appointment with `kind: 'walkin'`, so it occupies a chair through the same
  constraint. **An online booking can never be laid on top of a walk-in.** That is the thing most
  competitors get wrong.

When it fires, Postgres raises `23P01`. That is *expected traffic*, not a crash — it is caught and
returned as `{ ok: false, code: 'SLOT_TAKEN' }`, and the UI says *"That slot just got taken. Here's
what's still open."*

> `staff_id`, not `chair_id`. "Chair" is the product word; a chair **is** a `staff` row. There is no
> `chair_id` column anywhere.

---

## Fast start

You need **Node.js 20 or newer**. Nothing else — no database to sign up for, no Docker, no
connection string. Locally the app runs a full PostgreSQL 18 inside its own process and keeps it in
a folder.

```bash
npm install
cp .env.example .env.local     # Windows PowerShell: copy .env.example .env.local
npm run setup                  # migrate + seed
npm run dev                    # http://localhost:3000
```

The defaults in `.env.example` work as-is for local development — nothing to fill in.

| Role | Email | Password | Lands on |
|---|---|---|---|
| Customer | `customer@demo.test` | `demo1234` | `/home` |
| Salon owner | `owner@demo.test` | `demo1234` | `/dashboard/today` |
| Admin | `admin@demo.test` | `demo1234` | `/admin/salons` |

> **PGlite is single-process.** Stop `npm run dev` before running `npm run seed` or
> `npm run db:reset`, or the second process cannot take the lock on the data folder.

`npm run setup` creates the schema, installs the Postgres extensions, applies the exclusion
constraint, and seeds **15 salons** around central Dhaka with **29 chairs, 77 services, 41 accounts**
and four open days of real history — roughly 300 appointments and 65 reviews. It wipes and rewrites
its own tables, so re-running never doubles the data; the exact appointment and review counts move a
little between runs because the history is generated relative to the current time.

Full walkthrough and the command list: [`docs/SETUP.md`](docs/SETUP.md).

---

## Stack, and why

| Layer | Choice | Why this and not the alternative |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TS strict** | One repo, one deploy. Server Actions remove a whole API layer. |
| Styling | **Tailwind v4 + shadcn/ui** | v4 is CSS-first — tokens live in `app/globals.css` under `@theme`, no config file. shadcn copies components into the repo, so they were restyled to the design system rather than fought. |
| DB | **Postgres, two drivers** | PGlite (embedded PostgreSQL 18) locally, Neon in production, chosen by the shape of `DATABASE_URL`. Postgres itself is non-negotiable: the app needs `btree_gist` for the exclusion constraint and advisory transaction locks for serial numbering. See [Deploying](#deploying). |
| ORM | **Drizzle** | Tiny, no codegen step, no engine binary, and a first-class `sql` escape hatch — which this project needs constantly for the geo query. |
| Geo | **`cube` + `earthdistance`** | Real spherical distance from standard contrib, so the same SQL runs on the embedded database and on Neon. PostGIS would have forced a hosted database on day one. |
| Auth | **Better Auth** | Users live in *our* Postgres next to salons and appointments, so an owner and their salon are one join apart. |
| Maps | **Leaflet + OpenStreetMap** | No API key, no billing card. The map is a secondary view anyway, and it is never in the first paint. |
| Geocoding | **Pin-drop by the owner** | No quota, and more accurate than parsing Bangladeshi addresses. |
| Validation | **Zod**, server-side | Client validation is UX; server validation is security. |
| Client data | **TanStack Query**, polling screens only | Everything else is a Server Component. |
| Realtime | **Polling** (20 s customer, 10 s owner) | Honest about being approximate. Both intervals are one constant in `lib/constants.ts`; the upgrade path is one hook. |
| Motion | **Motion (`motion/react`)**, behind `@/components/motion` | Every primitive checks `prefers-reduced-motion` in one place, so no feature component can forget. |
| Tests | **Vitest** on the availability engine and the DB constraints | That is where the bugs are, and they are pure functions. |

### Free-tier constraints that shaped the architecture

Vercel Hobby cron runs **at most once per day**. So no core logic lives in a cron job — expiry,
no-shows and forgotten `in_progress` rows are cleaned up **lazily on read**, idempotently, from the
live path and the owner board. The daily cron is housekeeping only.

---

## How it is put together

```
app/
  (marketing)/         public landing, with the animated example board
  (auth)/              login · signup (?as=owner)
  (customer)/          home · salon/[slug] · salon/[slug]/book · serial/[id]
                       bookings · notifications · profile
  (owner)/dashboard/   today · calendar · services · staff · hours · settings · onboarding
  (admin)/admin/       salons · salons/[id] (approval) · users
  api/                 read-only route handlers: nearby · slots · live · board · queue · cron
                       (plus the Better Auth catch-all, the one that also takes POST)
lib/
  db/                  schema · dual-driver client · migration runner · seed
  auth/                Better Auth + the guards
  availability/        the engine — pure functions, `now` injected
  actions/             Server Actions (all mutations)
  validation/          one Zod schema per domain
  i18n/                en + bn dictionaries
components/
  ticket/              SerialTicket · LiveTicket · WaitBadge · NowServing   ← the signature
  motion/              the animation primitives, reduced-motion checked once
  ui/                  shadcn, restyled to the tokens
```

`/dashboard` redirects to `/dashboard/today`; `/admin` redirects to `/admin/salons`.

**Mutations are Server Actions. Reads are Server Components.** A route handler exists only when the
client must trigger the read itself — geolocation, polling, a client-side date change. There is no
duplicated read path.

**The availability engine never calls `new Date()`.** Every function takes `now: Date`. That is what
makes it testable and what stops timezone bugs from being undebuggable.

**Authorisation is per-action and server-side.** `middleware.ts` only checks that a session cookie
exists — it is a convenience, not a security boundary. Every owner action starts with
`requireSalonOwner(salonId)`, which re-reads the row and checks `ownerId` against the *session*
user, so a hand-edited `salonId` gets a 403 rather than someone else's salon.

**Money is `int` minor units** (BDT paisa) everywhere in the database, formatted only at the edge.
`appointment_items` stores name/price/duration snapshots, so editing a price tomorrow does not
rewrite what someone paid yesterday.

---

## Design

The artifact this product is made of is the **paper token**. Before any app existed, a Bangladeshi
salon ran on সিরিয়াল — a number, a chair, a time. So the interface is built out of **tickets, not
cards**: mono numerals, perforated edges (a real CSS edge, not an image), and the customer's stub
and the owner's dark board card are the *same component inverted* — the physical counterpart of a
torn ticket.

Three rules survive from the first design system and are not up for discussion:

1. **The wait number is the loudest thing on any row.** It is a wait board first.
2. **`SerialTicket` is the signature object.** The perforation stays a real CSS edge.
3. **Status is never colour alone.** Every badge carries fill, text and a shape cue, because
   colour-blind users, direct sunlight and cracked screens all break a colour-only signal.

Everything else was deliberately replaced. The original system was austere — six colours, one
animation, flat surfaces. [`docs/01-DESIGN-SYSTEM-V2.md`](docs/01-DESIGN-SYSTEM-V2.md) retired that
in favour of a contemporary, photography-led language: OKLCH tokens, gradient and glass surfaces,
generous radii, and real motion with `Reveal` / `Stagger` / `CountUp` primitives. The **now-serving
numeral flip is still the emotional peak** — nothing else in the app is allowed to be more dramatic,
and numbers never animate with a spring, because overshoot would show a wait time that is not true.

Display and body type are the **same typeface at different widths** (Anek Bangla on its `wdth`
axis) — exactly how a hand-painted signboard works, and one family covers Bangla and Latin with no
fallback jump. Space Mono is reserved for numerals only; that restriction is what makes it read as
a signature instead of a font choice.

> `docs/01-DESIGN-SYSTEM.md` (v1) is kept because its §5 screen layouts, §7 copy rules and §8–§9
> quality floor still bind. Its §2–§4 and §6 do not — read v2 for anything visual.

---

## What is not built

Saying no loudly, so scope creep has something to hit.

**Deliberately out of scope:** online payment, POS, inventory, commissions, payroll, multi-location
chains, a staff mobile app, loyalty points, chat, marketing campaigns, Google/Instagram booking
integrations. **Payment is cash at the shop.**

**Gaps that are real, and honest about it:**

- **No SMS.** It is the real channel in Bangladesh, but it costs money and needs a gateway.
- **No email.** `RESEND_API_KEY` is accepted and nothing reads it. Notifications are in-app only.
- **Cover images are a URL field, not an upload.** Vercel Blob is allow-listed in
  `lib/image-hosts.ts` but not wired up.
- **Bangla is a partial dictionary** — 142 of 728 strings. Customer-facing screens are translated;
  the owner dashboard stays in English because that is what shop staff read fastest while working.
  Untranslated keys fall back to English rather than shipping a machine-translated guess.
- **Admin cannot ban a user.** It can sign someone out of every device; a true ban needs extra
  columns on the Better Auth `user` table and a migration.
- **"Choose your barber" is not exposed.** The schema already supports it (`staffId` is on the
  appointment) — it is a UI change plus a slot-grouping change.
- **Wait-time learning is not built.** `startedAt`/`completedAt` actuals are already being stored
  for it. Per-salon, per-service averages replacing the owner's declared durations after ~30 samples
  is the honest version of "AI-powered", and it needs no model.

---

## Two places this deviates from the spec

Both are recorded here rather than quietly absorbed. The full list lives in the superseded-sections
table at the top of [`docs/00-BLUEPRINT.md`](docs/00-BLUEPRINT.md).

**1. PostGIS → `cube` + `earthdistance`.** The blueprint specifies `geometry(Point,4326)` with
`ST_DWithin`/`ST_Distance`. PostGIS is not available in any zero-install local Postgres, so `salons`
stores plain `lat`/`lng` columns and distance uses `ll_to_earth`/`earth_distance` with an
`earth_box` bounding-box prefilter against a functional GiST index. This is real spherical distance,
it is standard contrib, and it runs unchanged on a hosted Postgres.

> ⚠ `ll_to_earth` takes **latitude first** — the opposite order to `ST_MakePoint(lng, lat)`. Every
> call site that touches it carries a comment, because half the bugs in any geo feature are that line.

**2. The blueprint's Dhaka→Chittagong figure is wrong.** §7 asserts ~250 km. The true great-circle
distance between (23.8103, 90.4125) and (22.3569, 91.7832) is **~214 km** — verified against
Postgres `earth_distance` and against the haversine in `lib/utils/geo.ts`. 250 km is roughly the
*road* distance. The test asserts 214 km; the code was not bent to produce 250.

---

## Deploying

**→ Full step-by-step walkthrough: [`docs/DEPLOY.md`](docs/DEPLOY.md).** About 25 minutes, no card
required. Follow it literally rather than improvising the environment variables — two of them have
to be corrected *after* the first deploy, and getting that wrong looks exactly like a wrong password.

One app, two database drivers, chosen by the shape of `DATABASE_URL`:

| `DATABASE_URL` | Driver | Where |
|---|---|---|
| `.data/nextchair` (a folder path) | **PGlite** — PostgreSQL 18 running in-process | local, zero setup |
| `postgresql://…` | **Neon** — a hosted Postgres server | Vercel |

PGlite keeps the database in a folder, which is exactly why it cannot be deployed: Vercel's
filesystem is read-only and discarded between requests. So deployment needs Neon — one free account,
one connection string, **no code change**.

Two details worth knowing before you touch it:

- The Neon driver is **`neon-serverless` (WebSocket), not `neon-http`.** `createBooking` and
  `addWalkIn` take `pg_advisory_xact_lock` inside a transaction to serialise serial numbering,
  and the HTTP driver cannot do interactive transactions at all. Switching to it would break
  booking under concurrency — silently, under load, in production.
- Use Neon's **pooled** connection string (the host contains `-pooler`). Serverless functions
  open a connection per invocation and will exhaust an unpooled endpoint.

Migrations are a deliberate command, never part of `next build`: `npm run setup:remote` with
`DATABASE_URL` exported in your shell. Note that this is a **custom runner**
(`lib/db/migrate.ts`), not `drizzle-kit migrate` — it wraps the generated DDL in the raw-SQL
bookends that create the extensions and the exclusion constraint, which drizzle-kit cannot do. It
verifies `appointments_no_overlap` exists and fails loudly if it does not.

---

## Tests

```bash
npm run test
```

**157 tests across 12 files.** Only the availability engine, the utilities and the database
constraints are tested — that is where the bugs are, and most of them are pure functions.

The unit suite covers every case listed in blueprint §7, plus cross-midnight slot ownership,
zero-chair salons, and the status machine.

Three integration tests run against a real in-process Postgres with the real migrations applied:

- **`tests/integration/exclusion.test.ts`** proves the exclusion constraint rejects a same-chair
  overlap with SQLSTATE `23P01`, allows it once the blocking row is cancelled, and refuses to let a
  booking overlap a walk-in.
- **`tests/integration/live-loop.test.ts`** asserts **the product's core promise**: with both chairs
  busy the board reads `freeChairs 0 · wait 20 min · now serving #1`; the instant the owner
  completes the cut it reads `freeChairs 1 · wait 0 · now serving —`. It also checks that the board
  goes `stale` instead of inventing a number when the owner stops tapping, and that a forgotten
  `in_progress` row is swept up lazily on read with `completedAt = startedAt + expected` (not `now`,
  which would poison the duration actuals).
- **`tests/integration/write-paths.test.ts`** is the largest of the three and covers the mutation
  paths end to end: bookings routed around owner blocks and staff shifts, walk-ins that must finish
  before the shutter comes down, the rate limiter scoped so an owner can keep working through a
  burst of online bookings, cancellation returning `ILLEGAL_TRANSITION` rather than `TOO_LATE` for a
  haircut that already happened, notifications firing for the customer but not for an owner-typed
  walk-in, and price and duration being recomputed from the database and snapshotted onto the items.

`tests/db/driver.test.ts` checks the driver selection itself — that a folder path and a `memory://`
URL both pick PGlite, that `postgres://` and `postgresql://` pick Neon, and that the password never
reaches the loggable label.

The full gate, all four green as of this handoff:

```bash
npm run typecheck && npm run lint && npm run test && npm run build
```
