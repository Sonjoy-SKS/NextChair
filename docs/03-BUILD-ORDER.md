# NextChair — Build Order

> ### ⚠ This is the plan as written *before* the build. Phases 0–4 are all shipped.
>
> It is kept as a record of the intended sequence, not as instructions to follow now. Several
> steps below describe things that were deliberately built differently — implement from the code
> and from `docs/00-BLUEPRINT.md`'s superseded-sections table, not from this file.
>
> The ones that bite hardest:
>
> | Below it says | Reality |
> |---|---|
> | Phase 0.5 — `lib/db/index.ts` (**Neon HTTP driver**) | `neon-serverless` (WebSocket). The HTTP driver cannot do interactive transactions, and booking needs `pg_advisory_xact_lock` inside one. The driver is also **dual**: a folder path in `DATABASE_URL` selects PGlite, a `postgresql://` URL selects Neon. |
> | Phase 0.6, 1, 2 — `CREATE EXTENSION postgis`, `geometry(Point,4326)`, `ST_MakePoint(lng, lat)` — **lng first** | No PostGIS. `cube` + `earthdistance`, plain `lat`/`lng` columns, and `ll_to_earth(lat, lng)` — **lat first**, the opposite order. |
> | Acceptance — "succeeds against Neon", "in the Neon console" | Local development needs no Neon account at all. `npm run setup` against PGlite is the check. |
> | `npx drizzle-kit migrate` | `npm run db:migrate` — a custom runner (`lib/db/migrate.ts`) that wraps the generated DDL in the raw-SQL bookends `000_extensions.sql` and `999_constraints.sql`. drizzle-kit cannot apply those. |
> | Read `docs/01-DESIGN-SYSTEM.md` | Read **`docs/01-DESIGN-SYSTEM-V2.md`** first — it supersedes v1 §2–§4 and §6. |
> | "push to Vercel" after every phase | Deployment is real and works, but it is a deliberate one-off: `docs/DEPLOY.md`. |

Feed one phase at a time. Each phase ends with `typecheck && lint && test && build` green.
**Do not start a phase before the previous one is green.** A working phase 2 beats a half-built
phase 4.

The prompt blocks are meant to be pasted into Claude Code as-is.

---

## Phase 0 — Foundation

**Goal:** two roles can sign up, log in, and land on the right empty shell. Nothing works yet,
but the ground is correct.

Tasks
1. `create-next-app` — TypeScript, App Router, Tailwind, ESLint, `src` dir off, alias `@/*`.
2. `npx shadcn@latest add button input label select dialog sheet tabs badge skeleton sonner switch checkbox dropdown-menu alert-dialog popover`
3. `app/globals.css` — paste the full `@theme` block from design-system §2. Add the `.t-*` type
   classes and the `.ticket` perforation CSS.
4. `app/fonts.ts` — Anek Bangla (`axes: ['wdth']`) + Space Mono, wired into `app/layout.tsx`.
5. Drizzle: `drizzle.config.ts`, `lib/db/index.ts` (Neon HTTP driver), `lib/db/schema.ts` with
   every table from blueprint §4.2.
6. Hand-written migration `lib/db/migrations/0001_extensions_and_constraints.sql`:
   `CREATE EXTENSION postgis; CREATE EXTENSION btree_gist;`, the `appointments_no_overlap`
   exclusion constraint, and the `salons_location_geog_gix` functional index.
7. Better Auth: `lib/auth/auth.ts` (Drizzle adapter, email+password, `additionalFields`
   `role` + `phone`), `lib/auth/client.ts`, `app/api/auth/[...all]/route.ts`.
8. `lib/auth/guards.ts` — `requireUser`, `requireRole`, `requireSalonOwner`.
9. `middleware.ts` — session gate on `/home`, `/bookings`, `/serial`, `/profile`, `/dashboard`,
   `/admin`.
10. `/login`, `/signup` (with `?as=owner`), redirect by role after auth.
11. `lib/i18n/{en,bn}.ts` + `t()` helper. `lib/utils/{money,time,geo,errors}.ts`.
12. `lib/db/seed.ts` — 15 salons around `SEED_CENTER` with hours, 3–6 services, 1–3 chairs, a
    demo owner and a demo customer, plus **yesterday's completed appointments** so the history
    isn't empty.
13. `.env.example`, `vercel.json` with the single daily cron, README skeleton.

Acceptance
- `npm run db:migrate` then `npm run seed` succeeds against Neon.
- In the Neon console: `\d appointments` shows the exclusion constraint.
- Signing up as owner lands on `/dashboard/onboarding`; as customer on `/home`.
- Two manual inserts of overlapping appointments on the same chair → the second one **fails**.

```
Read docs/00-BLUEPRINT.md, docs/01-DESIGN-SYSTEM.md and CLAUDE.md in full, then do Phase 0
of docs/03-BUILD-ORDER.md.

Start by listing the files you'll create and the order, then implement. Two things I want you
to get exactly right rather than approximately:

1. The migration in lib/db/migrations that creates the postgis and btree_gist extensions, the
   partial exclusion constraint on appointments, and the functional GiST index on
   (location::geography). Write it as raw SQL by hand — drizzle-kit won't generate these.
2. The @theme token block and type scale from the design system, verbatim. No extra colours.

Then prove the exclusion constraint works by attempting two overlapping inserts in a scratch
script and showing me the error code.
```

---

## Phase 1 — Owner side

**Goal:** an owner can publish a real, complete salon from a phone, with no seed data help.

Tasks
1. `/dashboard/onboarding` — name, phone, area, address, then `PinDropMap` (Leaflet, dynamic
   `ssr: false`, draggable marker, "Use my location"). Saves `location` as
   `geometry(Point,4326)` — **lng first**.
2. `/dashboard/services` — inline-edit rows, duration and price steppers, active toggle, hidden
   group with Undo. `isActive = false` on remove.
3. `/dashboard/staff` — add/rename/deactivate chairs.
4. `/dashboard/hours` — 7 rows, open/close time, closed toggle, "copy to all days".
5. `/dashboard/settings` — `autoConfirm`, `acceptsWalkins`, `slotStepMin`, `bufferMin`,
   `minLeadMin`, cover image (Vercel Blob), `status: draft → pending`.
6. `OpenSwitch` — optimistic toggle with rollback on failure, visible on every dashboard screen.
7. Server Actions in `lib/actions/{salon,service,staff}.ts`, all guarded with
   `requireSalonOwner`.
8. A publish checklist that blocks going live: ≥1 active service, ≥1 chair, hours set, pin
   dropped. Show what's missing as a task list, not as an error.

Acceptance
- New owner → published salon in under 3 minutes on a 360px screen.
- Editing a price does not change any existing appointment total.
- Every action rejects a `salonId` belonging to another owner (test it by hand-editing the
  request).

```
Phase 1 of docs/03-BUILD-ORDER.md — the owner side.

Every Server Action must start with requireSalonOwner(input.salonId). Before you finish, show
me the diff of one action and explain how a logged-in owner is prevented from editing a
different salon's services.

PinDropMap is the risky component: Leaflet touches window on import, so it must be
dynamic(..., { ssr: false }) with a skeleton fallback, and the saved point must be
ST_SetSRID(ST_MakePoint(lng, lat), 4326) — longitude first. Add a comment there.
```

---

## Phase 2 — Customer side

**Goal:** a customer can find a salon and walk away with a serial number.

Tasks
1. `lib/availability/nearby.ts` — the PostGIS query from blueprint §6.4 plus batched live status
   in **one** additional query. No N+1.
2. `lib/availability/slots.ts` — `getSlots` per blueprint §6.2, pure, `now` injected.
3. `GET /api/salons/nearby`, `GET /api/salons/[id]/slots`, `GET /api/salons/[id]/live`
   (`force-dynamic`).
4. `/home` — `LocationGate` → wait board. Sort chips (Soonest / Nearest / Cheapest), radius
   change, collapsed "Closed now" group, 20 s polling paused on hidden tab, Map toggle that
   lazy-loads Leaflet.
5. `/salon/[slug]` — cover, `WaitBadge`, `NowServing`, `ServicePicker` with sticky total, tabs
   for contact / hours / map / reviews.
6. `/salon/[slug]/book` — 3 steps, `SlotGrid`, confirm with server-recomputed total.
7. `lib/actions/booking.ts` — `createBooking` exactly as blueprint §6.5: advisory transaction
   lock, serial assignment, snapshot items, `23P01` → `SLOT_TAKEN`.
8. `/serial/[id]` — the full ticket. `/bookings` — upcoming + history. Customer cancel with the
   ≥60-minute rule.
9. Vitest suite from blueprint §7. **All cases, not a sample.**

Acceptance
- Two browsers booking the same last slot at the same moment: one succeeds, one gets
  "That slot just got taken." No 500, no double booking in the DB.
- Location denied → area picker, not a dead end.
- `/home` first-load JS under 200 KB; no Leaflet in that bundle.
- Every test in blueprint §7 passes.

```
Phase 2 of docs/03-BUILD-ORDER.md — the customer side.

Write the Vitest cases from blueprint §7 first, then make getSlots pass them. Every function in
lib/availability takes `now: Date` — if you find yourself wanting new Date() inside one, that's
the signal the boundary is wrong.

createBooking must follow blueprint §6.5 step for step, including pg_advisory_xact_lock for
serial assignment and catching Postgres 23P01. When it's done, write a scratch script that
fires two concurrent createBooking calls at the same slot and show me that exactly one wins.

/home is the screen the whole product is judged on. Build it from design-system §5.1 — the wait
number is the largest element on each row, closed salons are grouped at the bottom, and a stale
salon shows "Last seen Xh ago" instead of a fake number.
```

---

## Phase 3 — The live engine

**Goal:** the owner taps `Done` and the customer's number drops within 20 seconds. This phase is
the product.

Tasks
1. `lib/availability/live.ts` — `getLiveStatus` per blueprint §6.3, including `confidence`.
2. `lib/availability/housekeeping.ts` — the three lazy rules from §6.7, idempotent, called from
   the live path and the owner board.
3. `/dashboard/today` — dark board per design-system §5.5. `ChairCard` with Start / Done /
   No-show, waiting list, `+ Add walk-in` sheet, day totals. 10 s polling.
4. `lib/actions/queue.ts` — `startService`, `completeService`, `markNoShow`, `addWalkIn`,
   `cancelBySalon`, `acceptBooking`, `rejectBooking`. All through `assertTransition`.
5. Walk-ins occupy the chair via the same exclusion constraint (`kind: 'walkin'`,
   `startsAt = estimated readyAt`).
6. `NowServing` flip animation + `aria-live`, reduced-motion respected.
7. `/dashboard/calendar` — day view, one column per chair, drag-free (tap to open).
8. `GET /api/cron/housekeeping` behind `CRON_SECRET`.
9. "Your turn" state on the ticket: 2px enamel border, guarded `navigator.vibrate(200)`.

Acceptance
- Owner taps `Done` on chair 1 → within 20 s the customer's `/serial/[id]` shows the new
  now-serving number and a lower wait, and `/home` re-ranks.
- Owner idle 90+ minutes → customer sees `stale` confidence and a "Call shop" CTA, not a made-up
  number.
- A walk-in added at 4:10 PM cannot be double-booked over by an online booking at 4:15 PM.
- An `in_progress` row from 4 hours ago is auto-completed on the next read, not left hanging.

```
Phase 3 of docs/03-BUILD-ORDER.md — the live engine. This is the part the whole idea depends on.

getLiveStatus goes in lib/availability/live.ts, pure, `now` injected, matching blueprint §6.3
including the confidence field. Write its tests first.

Then build /dashboard/today from design-system §5.5. It is dark, the buttons are 64px, and there
are only ever two actions visible per chair. I'd rather cut a feature from that screen than add
a third button to it.

Wire the lazy housekeeping rules from §6.7 into the live path — do not put them in a cron job,
Vercel Hobby only runs cron once a day.

When it's working, walk me through the full loop: customer books, owner starts, owner completes,
customer's number updates. Tell me the worst-case delay between the tap and the customer seeing
it, and where that delay comes from.
```

---

## Phase 4 — Polish and portfolio

Tasks
1. Reviews — prompt after `completed`, one per appointment, average on the salon card.
2. Notifications — in-app bell + optional Resend email on confirm / cancel / your-turn.
3. `/admin/salons` — approve `pending` → `active`, suspend.
4. Bangla toggle wired to the dictionary, `toBnDigits` on customer-facing numerals.
5. Every empty / error / offline state audited against design-system §9.
6. `robots.txt`, `sitemap.ts`, per-salon OG images, metadata.
7. Simple rate limit on `createBooking` and `addWalkIn` (a `created_at` count check is enough —
   no Redis needed at this scale).
8. README: the problem, a 40-second GIF of the live loop, the stack table with *reasons*, the
   schema diagram, local setup, the deploy steps, and an honest "what's not built yet."

Acceptance
- A stranger can clone, `.env.local`, migrate, seed, and run it in under 10 minutes.
- The README leads with the wait-board GIF, because that's the idea.

---

## Sanity checks along the way

Run these before each phase closes. Each one has caught a real bug in an app like this:

| Check | Should happen |
|---|---|
| Book the same last slot from two browsers at once | one wins, one sees "just got taken" |
| Cancel a booking, then rebook the freed slot | works |
| Owner sets a price to ৳300 after someone booked at ৳250 | old appointment still says ৳250 |
| Hide a service that has past appointments | history intact, service gone from customer view |
| A 30-minute service at 9:45 PM with 10 PM closing | slot not offered |
| Cross-midnight: salon open till 1 AM | slots don't spill into the wrong `localDate` |
| Device clock set 3 hours forward | server times are unaffected |
| Location permission denied, then granted later | no stuck state, no repeated nagging |
| Owner phone loses signal mid-`Done` | optimistic UI rolls back, no phantom completion |
| Airplane mode on `/home` | offline state, cached last-known list, no white screen |
| 50 salons within 3 km | one nearby query + one live query, not 51 |

---

## Where this goes next (don't build these yet)

Written down so you can talk about them in a viva or an interview without scope-creeping now:

- **Wait-time learning** — you're already storing `startedAt` / `completedAt`. Per-salon,
  per-service actual averages replace the owner's declared durations after ~30 samples. This is
  the honest version of "AI-powered" and it needs no model.
- **SMS "your turn"** — the real channel in Bangladesh. Costs money; needs a gateway.
- **Deposit to cut no-shows** — bKash / SSLCommerz. Only worth it once no-show rate is measured.
- **Websockets** — replace polling behind the existing hook when Hobby stops being enough.
- **Choose your barber** — the schema already supports it (`staffId` is on the appointment); it's
  a UI change plus a slot-grouping change.
