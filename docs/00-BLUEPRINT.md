# NextChair — Technical Blueprint

> Working name: **NextChair**. Rename freely (`APP_NAME` in `lib/constants.ts`).
> The Bangla word the product is really about is **সিরিয়াল** — "your turn". That word is the
> spine of the UI copy and of the design system (see `01-DESIGN-SYSTEM-V2.md`).

This document is the single source of truth for what gets built. `CLAUDE.md` in the repository
root holds the rules the coding agent must follow — `02-CLAUDE.md` in this folder is the original
template it grew from and is kept only for provenance. `03-BUILD-ORDER.md` holds the sequenced
tasks. Read all three before writing code.

**Just want to run it?** `docs/SETUP.md`. **Just want to deploy it?** `docs/DEPLOY.md`.

---

> ### ⚠ Superseded sections — read before trusting the text below
>
> Four parts of this blueprint no longer describe the code, and were superseded deliberately.
> The two that changed the *design* are argued in `README.md`; this note exists so nobody
> implements from a stale spec.
>
> | Section | Says | Reality |
> |---|---|---|
> | §2 stack, §4.2, §4.3, §6.4, §9.3–9.6, §11 trap 1 | Neon Postgres + **PostGIS** — `geometry(Point,4326)`, `ST_DWithin`, `ST_Distance`, `ST_MakePoint(lng, lat)`, `salons_location_geog_gix` | **No PostGIS anywhere.** `salons` stores plain `lat`/`lng` and distance uses `cube` + `earthdistance` — `ll_to_earth` / `earth_distance` with an `earth_box` prefilter against a functional GiST index. Both are standard contrib and run unchanged on PGlite *and* on Neon. ⚠ `ll_to_earth` takes **latitude first**, the opposite order to `ST_MakePoint`. §11 trap 1 is therefore inverted — read it as "latitude first". |
> | §4.3, §9.5 | `CREATE EXTENSION postgis`, run by hand in the Neon SQL editor | `CREATE EXTENSION cube; earthdistance; btree_gist;` — see `lib/db/sql/000_extensions.sql`, applied automatically by the migration runner. There is nothing to paste into a SQL editor. **`btree_gist` and the `appointments_no_overlap` exclusion constraint are unaffected and fully implemented.** |
> | §7 | `geo: Dhaka → Chittagong ≈ 250 km (±10 km)` | **~214 km.** 250 km is the *road* distance; the great-circle distance between (23.8103, 90.4125) and (22.3569, 91.7832) is 214 km. The test asserts the true figure and the code was not bent to match the spec. |
> | §9 steps 5–6 | `CREATE EXTENSION postgis` in the Neon console, then `npx drizzle-kit migrate` | **The destination is right — Vercel + Neon is the deploy target and it works.** The steps are not. `lib/db/index.ts` chooses its driver from the *shape* of `DATABASE_URL`: a folder path → **PGlite** (embedded PostgreSQL 18, local, zero setup); a `postgresql://` URL → **Neon**. No code changes between them. Migrations run through the custom runner (`npm run setup:remote`), never `drizzle-kit migrate`, because drizzle-kit cannot apply the raw-SQL bookends. Follow **`docs/DEPLOY.md`** — it is the tested walkthrough and supersedes §9 entirely. |
>
> **`01-DESIGN-SYSTEM.md` §2–§4 and §6 are also superseded**, by `01-DESIGN-SYSTEM-V2.md`
> (decision of 2026-08-18: the product moved to a contemporary, photography-led visual language
> with real motion). Its §5 screen layouts, §7 copy rules and §8–§9 quality floor still bind.

---

## 1. The problem, stated precisely

At a salon, the customer's real question is not *"can I book a 4pm slot?"* — it is:

> **"Where can I sit in a chair soonest, and how long until I walk out?"**

Existing salon software (Fresha, Booksy, Vagaro, Zenoti) solves *appointments*. It mostly does
not solve *walk-in queues*, and the two streams fight each other: an appointment gets buried
while three walk-ins are waiting. Products that do both treat the walk-in queue as the premium
feature.

So the product thesis is:

**NextChair is a live wait-time board first, and a booking app second.**

Two consequences that drive every decision below:

1. The customer's default screen is **not a map and not a salon directory**. It is a list of
   nearby salons sorted by *time until you are done* (travel + wait), each with one large number.
2. Live data is only true if the owner touches the app during the day. So the owner's primary
   screen is a **two-button board** (`Start` / `Done`), usable one-handed, standing up, with
   wet hands. Every other owner feature is secondary. If the owner won't tap those buttons,
   the product is dead — design for that, not for feature count.

### Users

| Role | Device reality | Primary need |
|---|---|---|
| Customer | Mid-range Android, mobile data, one hand | "Free now or 20 min? Which shop? Book it." |
| Salon owner / manager | Shared phone or wall tablet, busy, low tech confidence | "Who's next. Mark done. Add a service. Set price." |
| Admin (you) | Desktop | Approve salons, suspend spam |

### Out of scope for v1 (say no loudly)

Online payment, POS, inventory, commissions, payroll, multi-location chains, staff mobile app,
loyalty points, chat, marketing campaigns, Google/Instagram booking integrations.
Payment is **cash at shop**. Write this in the README so scope creep has something to hit.

---

## 2. Stack decisions (with the reason, so they can be argued with)

| Layer | Choice | Why this and not the alternative |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript strict** | One repo, one deploy, Server Actions remove a whole API layer. Latest stable line is 16.x. |
| Styling | **Tailwind CSS v4 + shadcn/ui** | v4 is CSS-first (`@theme` in `globals.css`, no `tailwind.config.js`), OKLCH colors. shadcn copies components into the repo, so they can be restyled to the design system instead of fought. |
| DB | **Neon serverless Postgres** | Vercel no longer sells its own Postgres — the Vercel Marketplace Neon integration *is* the path, and it wires env vars automatically. Free plan is permanent (~0.5 GB storage, ~100 compute-hours/project/month, scale-to-zero after 5 min idle). Postgres is required anyway for PostGIS + exclusion constraints. |
| ORM | **Drizzle ORM + drizzle-kit** | Tiny bundle, no codegen step, no engine binary → good serverless cold starts. Native `geometry` column type for PostGIS and a first-class `sql` escape hatch, which this project needs constantly. Prisma 7 would also work; Drizzle is the lighter default for greenfield Next.js + Neon in 2026. |
| Auth | **Better Auth** | Users live in *our* Postgres next to salons and appointments, has a Drizzle adapter, and is where active development in this space now happens (Auth.js v5 is mostly relevant to apps already on it). Email+password is enough; Google OAuth optional. |
| Maps | **Leaflet + OpenStreetMap tiles** (`react-leaflet`, dynamic import, `ssr: false`) | No API key, no billing card, no Google Cloud project. The map is a *secondary* view anyway. |
| Geocoding | **Pin-drop on a map** by the owner | No geocoding API needed, no quota, and more accurate than parsing Bangladeshi addresses. Optional: Nominatim search box (free, rate-limited, needs attribution). |
| Validation | **Zod** on every input, server-side | Client validation is UX; server validation is security. |
| Client data | **TanStack Query** for the polling screens only | Live board + queue need refetch-on-interval. Everything else is Server Components. |
| Realtime | **Polling** (20 s live board, 10 s owner board) | No websockets on Hobby, and polling is honest about being approximate. Upgrade path: Pusher/Ably/Supabase Realtime behind one hook. |
| Email | **Resend** (optional, phase 4) | Free tier, 3 templates. SMS is the real BD channel but costs money — phase 5. |
| Images | **Vercel Blob** | Already on Vercel, one token. |
| Hosting | **Vercel Hobby** | GitHub push → deploy. |
| Tests | **Vitest** on the availability engine only | See §7. |

### Free-tier constraints that shape the architecture

- **Vercel Hobby cron runs at most once per day**, fires anywhere inside the scheduled hour,
  UTC only. So: **never put core logic in a cron job.** Expiry and cleanup happen *lazily on
  read* (§6.5). One daily cron for housekeeping only.
- Keep every request fast and every function short — assume a tight max duration on Hobby.
  No N+1 queries on the nearby screen; batch live status in one SQL round trip.
- Neon scales to zero after ~5 min idle, so the first request after a quiet period is slow
  (~500 ms wake). Show skeletons, never a blank screen. Don't call this a bug in the demo —
  call it scale-to-zero.

---

## 3. Architecture

```
Browser (mobile-first)
  ├─ Server Components ──────────► direct Drizzle queries (no fetch hop)
  ├─ Server Actions ────────────► mutations (book, cancel, start, done, CRUD)
  └─ Route Handlers (GET only) ──► /api/salons/nearby      ← needs browser geolocation
                                   /api/salons/[id]/live    ← polled
                                   /api/salons/[id]/slots   ← date changes client-side
                                   /api/me/queue            ← polled
                                   /api/cron/housekeeping   ← CRON_SECRET
                                        │
                                   Drizzle ORM
                                        │
                              Neon Postgres + PostGIS + btree_gist
```

**Rule:** mutations are Server Actions, reads are Server Components, and a Route Handler exists
only when the client must trigger the read itself (geolocation, polling, date picker). No
duplicated read paths.

### Folder structure

```
.
├── CLAUDE.md                     ← copy of 02-CLAUDE.md
├── docs/{00-BLUEPRINT,01-DESIGN-SYSTEM,03-BUILD-ORDER}.md
├── drizzle.config.ts
├── vercel.json                   ← one daily cron
├── app/
│   ├── layout.tsx  globals.css   ← @theme tokens live here
│   ├── (marketing)/page.tsx
│   ├── (auth)/login/  signup/
│   ├── (customer)/
│   │   ├── home/                 ← the wait board (default after login)
│   │   ├── salon/[slug]/         ← profile, services, slots
│   │   ├── salon/[slug]/book/    ← booking flow
│   │   ├── serial/[id]/          ← live ticket for one booking
│   │   ├── bookings/             ← upcoming + history
│   │   └── profile/
│   ├── (owner)/dashboard/
│   │   ├── today/                ← THE board: now serving / next / start / done
│   │   ├── calendar/             ← day view per chair
│   │   ├── services/  staff/  hours/  settings/
│   │   └── onboarding/           ← create salon, drop pin
│   ├── (admin)/admin/salons/
│   └── api/…
├── components/
│   ├── ui/                       ← shadcn, restyled to tokens
│   ├── ticket/                   ← SerialTicket, WaitBadge, NowServing (the signature)
│   ├── salon/  booking/  owner/  map/
├── lib/
│   ├── db/{index.ts,schema.ts,seed.ts,migrations/}
│   ├── auth/{auth.ts,client.ts,guards.ts}
│   ├── availability/{slots.ts,live.ts,nearby.ts,constants.ts}
│   ├── actions/{booking.ts,salon.ts,service.ts,staff.ts,queue.ts}
│   ├── validation/*.ts
│   └── utils/{time.ts,money.ts,geo.ts,errors.ts}
└── tests/availability/*.test.ts
```

---

## 4. Data model

Money: **integer minor units** (`priceMinor`, BDT paisa) — never floats.
Time: **all `timestamptz`, stored UTC.** Salon-local reasoning uses `salon.timezone`
(default `Asia/Dhaka`) with `date-fns-tz`. Opening hours are stored as `time` (local wall
clock) plus weekday, never as timestamps.

### 4.1 Auth tables

Generated by Better Auth's Drizzle schema (`user`, `session`, `account`, `verification`), with
`additionalFields` on `user`:

```ts
role: 'customer' | 'owner' | 'admin'   // default 'customer'
phone: string | null                   // BD format, used for the shop to call back
```

### 4.2 Domain tables

```
salons
  id              uuid pk
  ownerId         → user.id           (one owner : many salons; UI shows one)
  name, slug(uniq), phone, about
  addressLine, area, city             (free text; area is what customers recognise)
  timezone        text default 'Asia/Dhaka'
  location        geometry(Point,4326)   ⚠ x = LONGITUDE, y = latitude
  coverImageUrl
  status          'draft'|'pending'|'active'|'suspended'   default 'draft'
  isOpenNow       boolean default false   ← owner's manual master switch
  acceptsWalkins  boolean default true
  autoConfirm     boolean default true    ← false = owner must accept each booking
  slotStepMin     int default 15
  bufferMin       int default 5           ← padding after each service
  minLeadMin      int default 30          ← can't book less than this from now
  createdAt, updatedAt
  idx: gist(location), gist((location::geography)), (status), (slug)

salon_hours                              one row per weekday
  id, salonId, weekday 0..6, opensAt time, closesAt time, isClosed bool
  unique(salonId, weekday)

services
  id, salonId, name, nameBn?, description
  priceMinor int, durationMin int
  category 'hair'|'beard'|'facial'|'color'|'spa'|'other'
  isActive boolean default true         ← "remove service" = set false, NEVER hard delete
  sortOrder int
  idx: (salonId, isActive)

staff                                    a staff row == a chair
  id, salonId, name, avatarUrl, isActive boolean default true
  idx: (salonId, isActive)

staff_hours                              optional override of salon_hours
  id, staffId, weekday, startsAt time, endsAt time

blocks                                   break / leave / lunch / machine down
  id, salonId, staffId nullable, startsAt tstz, endsAt tstz, reason
  idx: (salonId, startsAt)

appointments
  id              uuid pk
  salonId, staffId
  customerId      → user.id  NULLABLE   (null = owner added a walk-in by name)
  customerName, customerPhone           ← snapshot, survives account deletion
  kind            'booking' | 'walkin'
  status          'pending'|'confirmed'|'in_progress'|'completed'
                  |'cancelled_by_customer'|'cancelled_by_salon'|'no_show'
  startsAt, endsAt tstz                 ← for walk-ins these are the *estimate*
  localDate       date                  ← salon-local calendar date, set on insert
  serial          int                   ← human token number, per salon per localDate
  totalMinor      int
  notes
  startedAt, completedAt tstz           ← ACTUALS. These train the wait estimator.
  cancelReason
  createdAt, updatedAt

  unique(salonId, localDate, serial)
  EXCLUDE USING gist (
      staffId WITH =,
      tstzrange(startsAt, endsAt) WITH &&
  ) WHERE (status IN ('pending','confirmed','in_progress'))
  idx: (salonId, localDate), (customerId, startsAt desc), (staffId, startsAt)

appointment_items                        an appointment = 1..n services
  id, appointmentId, serviceId
  nameSnapshot, priceMinorSnapshot, durationMinSnapshot
  ⚠ snapshots so a later price change never rewrites history

reviews                                  phase 4
  id, salonId, appointmentId unique, customerId, rating 1..5, comment, createdAt

notifications
  id, userId, type, title, body, data jsonb, readAt, createdAt
```

### 4.3 The two constraints that make this app correct

Both need raw SQL in a Drizzle migration (drizzle-kit will not generate them):

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- required to mix `=` with a range in EXCLUDE

ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('pending','confirmed','in_progress'));

CREATE INDEX salons_location_geog_gix ON salons USING gist ((location::geography));
```

The exclusion constraint is the **only** thing that actually prevents double-booking. An
application-level "is this slot free?" check is a race condition with extra steps: two requests
can both read *free* before either writes. Keep the app-level check for a nice error message,
but treat the database as the authority. The partial `WHERE` clause is what lets a cancelled
appointment free its slot for someone else.

---

## 5. Auth & authorisation

```
signup?as=owner  → creates user with role 'owner' → forced to /dashboard/onboarding
signup           → role 'customer' → /home
```

- `middleware.ts` gates route groups by session presence only (cheap).
- **Real authorisation is per-action, server-side.** Never trust a role from the client, never
  trust a `salonId` from the client without checking ownership.

```ts
// lib/auth/guards.ts
export async function requireUser()                      // → session or redirect('/login')
export async function requireRole(role: Role)            // → user or 403
export async function requireSalonOwner(salonId: string) // → salon or 403  ← use in EVERY owner action
```

Every owner Server Action starts with `const salon = await requireSalonOwner(input.salonId)`.
No exceptions. This is the single most likely place for a security hole in this app.

---

## 6. Business logic (the part worth getting right)

All of it lives in `lib/availability/` as **pure functions that take `now: Date` as an
argument**. Never call `new Date()` inside them — that is what makes them testable and what
prevents timezone bugs from being undebuggable.

### 6.1 Constants (`lib/availability/constants.ts`)

```ts
FREE_HORIZON_MIN = 20   // a chair with an appointment starting inside this is "busy"
DEFAULT_RADIUS_M = 3000
MAX_RADIUS_M     = 15000
WALK_SPEED_M_PER_MIN = 70   // ~4.2 km/h, used for "time until done"
STALE_IN_PROGRESS_MIN = 180  // auto-complete forgotten in_progress rows
```

### 6.2 Slot generation — `getSlots({ salon, staff, services, date, now })`

```
duration = Σ services.durationMin + salon.bufferMin
for each active staff:
    window   = staff_hours[weekday] ?? salon_hours[weekday]     (skip if isClosed)
    busy[]   = appointments (pending|confirmed|in_progress) that day for this staff
             ∪ blocks for this staff or the whole salon
    free[]   = window − busy                                    (interval subtraction)
    for t = ceilTo(window.start, slotStepMin); t + duration ≤ window.end; t += slotStepMin:
        if [t, t+duration) ⊆ some free interval → emit { t, staffId }
drop every slot where t < now + salon.minLeadMin
group by t → [{ time, staffIds[] }]
```

Return grouped by time, not by staff — the customer picks a time, the server picks the chair
(least-loaded of the eligible staff). "Choose your barber" is a phase-4 feature.

### 6.3 Live status — `getLiveStatus({ salon, staff, appointments, now })`

This produces the number on the wait board. One function, one shape:

```ts
type LiveStatus = {
  isOpen: boolean
  totalChairs: number
  freeChairs: number
  waitMin: number          // 0 when freeChairs > 0
  nowServingSerial: number | null
  queueLength: number      // waiting walk-ins + confirmed appts in next hour
  confidence: 'live' | 'stale'   // 'stale' if owner hasn't touched the app in 90 min
}
```

```
if !salon.isOpenNow OR now ∉ salon_hours[today] → { isOpen: false }

for each on-shift staff:
    inProgress = appointment with status 'in_progress' for this staff
    if inProgress:
        expected  = Σ item.durationMinSnapshot
        busyUntil = max(now, inProgress.startedAt + expected)      // never in the past
    else if next confirmed appt starts within FREE_HORIZON_MIN:
        busyUntil = that appointment's endsAt
    else:
        busyUntil = now                                            // free
    queueAhead = Σ duration of waiting walk-ins assigned to this staff
    readyAt    = busyUntil + queueAhead

freeChairs = count(staff where readyAt ≤ now)
waitMin    = freeChairs > 0 ? 0 : round((min(readyAt) − now) / 60_000)
```

**`confidence` is a feature, not a hedge.** If the owner last tapped a button 90+ minutes ago,
the board says *"Last updated 2h ago"* instead of a fake live number. Lying about wait time
once loses the customer forever.

### 6.4 Nearby search — `lib/availability/nearby.ts`

One SQL query, then one batched live-status query. Never a loop of queries.

```sql
SELECT s.id, s.slug, s.name, s.area, s.cover_image_url, s.is_open_now,
       ST_Distance(s.location::geography,
                   ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography) AS distance_m
FROM salons s
WHERE s.status = 'active'
  AND ST_DWithin(s.location::geography,
                 ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, $radius_m)
ORDER BY distance_m
LIMIT 50;
```

⚠ **SUPERSEDED — see the table at the top.** The query above is PostGIS and is not what runs.
The implementation is `ll_to_earth` / `earth_distance` / `earth_box` in
`lib/availability/nearby.ts`, and **`ll_to_earth` takes latitude first** — the opposite order to
`ST_MakePoint(lng, lat)`. Half the bugs in any geo feature are this line, so every call site
carries a comment. The test asserts a known Dhaka point is ~0 m from itself and **~214 km** from
Chittagong (not 250 km — see below).

Then rank by what the customer actually cares about:

```ts
timeUntilDone = distance_m / WALK_SPEED_M_PER_MIN + live.waitMin
sort: open salons first, then timeUntilDone asc
```

Default sort = **Soonest**. Offer `Nearest` and `Cheapest` as chips. Closed salons render in a
collapsed "Closed now" group at the bottom, never interleaved.

### 6.5 Booking transaction (`lib/actions/booking.ts`)

```ts
'use server'
createBooking(input)                    // { salonId, serviceIds[], startsAt, notes? }
1  const user = await requireUser()
2  zod parse
3  load salon + services from DB        ← recompute duration & price server-side.
                                          A client-sent price is a free haircut.
4  reject if salon.status !== 'active' || !within hours || startsAt < now + minLeadMin
5  db.transaction(async tx => {
     await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${salonId + localDate}))`)
     serial  = (SELECT COALESCE(MAX(serial),0)+1 FROM appointments WHERE salon_id=… AND local_date=…)
     staffId = leastLoadedEligibleStaff(...)
     insert appointment { status: salon.autoConfirm ? 'confirmed' : 'pending', serial, … }
     insert appointment_items (with snapshots)
   })
6  catch Postgres 23P01 (exclusion_violation)
     → return { ok:false, code:'SLOT_TAKEN' }   // UI refetches slots, shows "just got taken"
7  revalidatePath('/bookings'); revalidateTag(`salon:${salonId}`)
8  return { ok:true, appointmentId, serial }
```

The advisory transaction lock serialises serial-number assignment per salon per day without
locking the whole table. The unique constraint on `(salonId, localDate, serial)` is the backstop.

### 6.6 Status machine

```
                    ┌──────────── cancelled_by_customer  (customer, ≥60 min before start)
pending ──accept──► confirmed ──start──► in_progress ──done──► completed
   │                    │                                 └──► no_show (owner)
   └──reject──► cancelled_by_salon ◄──cancel── (owner, any time before in_progress)
```

Enforce transitions in one function — `assertTransition(from, to, actor)` — not scattered
across route handlers. Illegal transition = 409, never a silent no-op.

Walk-in added by owner: insert with `kind:'walkin'`, `status:'confirmed'`,
`startsAt = estimated readyAt`, `endsAt = startsAt + duration`. It occupies the chair in the
exclusion constraint like anything else, so appointments and walk-ins can never collide. **That
single decision is what most competitors get wrong.**

### 6.7 Lazy housekeeping (because cron is once a day)

Run inside `getLiveStatus` and on the owner's today screen, cheap and idempotent:

- `in_progress` older than `STALE_IN_PROGRESS_MIN` → `completed`, `completedAt = startedAt + expected`
- `pending` whose `startsAt` has passed → `cancelled_by_salon`, reason `'expired'`
- `confirmed` whose `endsAt` passed 30+ min ago and never started → `no_show`

Daily cron (`0 20 * * *` = 02:00 Dhaka) only: delete notifications older than 60 days, recompute
per-service average actual duration from `startedAt`/`completedAt`.

---

## 7. Tests (Vitest — narrow and non-negotiable)

Only `lib/availability/*` gets tests. That is where the bugs are, and they're pure functions.

```
slots: closed day → []
slots: 10:00–13:00 open, 45 min service, step 15 → 10:00…12:15, not 12:30
slots: existing 11:00–11:45 appt on the only chair → no slot overlaps it
slots: two chairs, one busy → the slot still appears, with one staffId
slots: now = 09:50, minLeadMin 30 → 10:00 slot dropped, 10:30 kept
slots: cancelled appointment does not block its old slot
slots: block 12:00–12:30 removes overlapping slots
live: no in_progress, next appt in 45 min → freeChairs 1, waitMin 0
live: no in_progress, next appt in 10 min → freeChairs 0
live: in_progress started 40 min ago, 30 min service → busyUntil = now (never negative)
live: owner last action 3h ago → confidence 'stale'
live: salon.isOpenNow false → isOpen false regardless of hours
geo:  Dhaka point → itself ≈ 0 m; → Chittagong ≈ 214 km   ← 250 km below was wrong; see top
money:priceMinor 45000 → "৳450"
```

---

## 8. Environment variables

```bash
DATABASE_URL=                 # Neon pooled connection string (Vercel integration sets it)
BETTER_AUTH_SECRET=           # openssl rand -base64 32
BETTER_AUTH_URL=              # http://localhost:3000 | https://<app>.vercel.app
NEXT_PUBLIC_APP_URL=
CRON_SECRET=                  # Bearer token checked in /api/cron/housekeeping
NEXT_PUBLIC_MAP_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
# optional
RESEND_API_KEY=
BLOB_READ_WRITE_TOKEN=
NEXT_PUBLIC_SEED_CENTER_LAT=23.8103
NEXT_PUBLIC_SEED_CENTER_LNG=90.4125
```

Commit `.env.example` with every key and no values. Never commit `.env.local`.

---

## 9. Deployment

1. `git init`, push to GitHub (`.gitignore` must include `.env*.local`, `.next`, `node_modules`).
2. Vercel → Import Project → framework auto-detected.
3. Vercel → Storage → Marketplace → **Neon** → create → it injects `DATABASE_URL`.
4. Add the remaining env vars for Production **and** Preview.
5. In the Neon SQL editor: `CREATE EXTENSION postgis; CREATE EXTENSION btree_gist;`
6. `npx drizzle-kit migrate` locally against the Neon URL (do **not** run migrations at build time).
7. `npm run seed` — 15 fake salons around `SEED_CENTER`, one demo owner
   (`owner@demo.test` / `demo1234`) and one demo customer. **An empty map is a dead demo.**
8. Push to `main` → deploy. Preview deploys get their own Neon branch if you enable it.

`vercel.json`:
```json
{ "crons": [{ "path": "/api/cron/housekeeping", "schedule": "0 20 * * *" }] }
```
More frequent than daily **fails the deploy on Hobby**. That's why §6.7 exists.

---

## 10. Phases

| Phase | Ships | Done when |
|---|---|---|
| 0 | Scaffold, tokens, DB, migrations, auth, seed | Two roles can sign up and land on the right shell |
| 1 | Owner: onboarding + pin drop, services, staff, hours, open/close switch | An owner can publish a real salon from scratch on a phone |
| 2 | Customer: nearby wait board, salon page, slots, booking, serial ticket | A customer can book and see their token number |
| 3 | Live engine, owner today board, walk-ins, cancel/no-show, lazy housekeeping | Owner taps Done → customer's wait number drops within 20 s |
| 4 | Reviews, notifications, admin approval, Bangla toggle, empty/error states, README + screenshots | Portfolio-ready |

Ship each phase to Vercel before starting the next. A working phase 2 beats a broken phase 4.

---

## 11. Known traps — read before coding

1. **`ST_MakePoint(lng, lat)`** — longitude first, always.
2. **Never `new Date()` inside availability logic.** Pass `now`.
3. **Never hard-delete a service.** `isActive = false`, or you corrupt appointment history.
4. **Never trust client price or duration.** Recompute from the DB inside the transaction.
5. **`23P01` is expected traffic**, not a crash. Catch it and say "someone just took that slot."
6. **`revalidatePath` after every mutation**, or the owner taps Done and nothing visibly changes.
7. **Leaflet must be `dynamic(..., { ssr: false })`** — it touches `window` on import.
8. **Tailwind v4 has no `tailwind.config.js`.** Tokens go in `globals.css` under `@theme`.
9. **Hobby cron is daily.** Anything more frequent fails at deploy time.
10. **Don't fake live data in the seed.** Seed *history*; let live status compute to "Closed"
    at 3 a.m. if that's the truth. A demo that lies is a demo you can't defend in a viva.
