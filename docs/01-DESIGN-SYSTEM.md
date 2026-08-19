# NextChair — Design System & UI Spec

Build the UI from this document. Do not improvise a second visual language, and do not paste
shadcn defaults unchanged — every shadcn component gets restyled to the tokens below.

---

## 1. Direction

**The artifact this product is made of is the paper token.** Before any app existed, a
Bangladeshi salon ran on *সিরিয়াল* — your place in line, sometimes a scrap of paper, usually just
memory and trust. That token is the whole product: a number, a chair, a time. So the interface
is built out of tickets, not cards.

Three directions were considered and two were dropped:

- ~~Barber pole~~ — red/white/blue stripes: instantly readable, instantly generic.
- ~~Mirror & chrome~~ — gradients and reflections: illegible at 400 nits in daylight on a ৳12,000 phone.
- **The Token** — mono numerals, perforated edges, stamped statuses, enamel-paint colour. Chosen
  because the number *is* the content, and because it comes from the shop's own world instead of
  from a UI kit.

**One bold element, everything else quiet:** the `SerialTicket`. It appears in three forms and
nowhere else does the design raise its voice.

**The customer's home screen is a wait board, not a map.** Maps are slow, and a map answers
"where" when the question is "how soon." The map is a toggle. The default is a ranked list with
one enormous number per row.

**The owner's today screen is a different aesthetic on purpose:** dark, high-contrast, two huge
buttons — it may be propped on a shelf and read from across the room.

---

## 2. Tokens

Tailwind v4 — no `tailwind.config.js`. Everything lives in `app/globals.css`:

```css
@import "tailwindcss";

@theme {
  /* ── colour ───────────────────────────────────────────── */
  --color-ink:        #0F1419;   /* text, ticket print, owner board bg */
  --color-ink-soft:   #2B3440;
  --color-slate:      #5A6672;   /* muted text, dividers */
  --color-mirror:     #E7EBEE;   /* page ground — cool tile grey, NOT cream */
  --color-chalk:      #FCFDFD;   /* card surface */
  --color-enamel:     #0B6B5A;   /* brand. hand-painted signboard green */
  --color-enamel-ink: #06423A;   /* enamel text on light backgrounds */
  --color-amber:      #F2C14E;   /* short wait */
  --color-signal:     #D0402A;   /* long wait, closed, destructive */
  --color-line:       #CBD3D9;   /* 1px borders */

  /* ── type ─────────────────────────────────────────────── */
  --font-display: var(--font-anek);   /* Anek Bangla, wdth 75, wght 700 */
  --font-body:    var(--font-anek);   /* Anek Bangla, wdth 100, wght 400/500 */
  --font-token:   var(--font-space);  /* Space Mono 700 — numerals only */

  /* ── radius: tickets are cut, not rounded ─────────────── */
  --radius-ticket: 4px;
  --radius-card:   10px;
  --radius-pill:   999px;

  /* ── elevation: one shadow, used sparingly ────────────── */
  --shadow-lift: 0 1px 2px rgb(15 20 25 / .06), 0 8px 24px -12px rgb(15 20 25 / .18);
}
```

### Why this palette

The ground is **cool grey-green**, not the cream-and-terracotta that every generated interface
lands on. The brand green comes from the enamel paint on hand-lettered shop signs; the amber and
the red-orange are the only other colours in the system and they exist to encode *state*, never
to decorate. Total palette: 6 hues. If a fourth accent appears, delete it.

### Status is never colour alone

| State | Fill | Text | Label EN | Label BN | Shape cue |
|---|---|---|---|---|---|
| Free now | `enamel` | `chalk` | Free now | এখনই ফাঁকা | filled dot |
| ≤ 20 min | `amber` | `ink` | ~15 min | ~১৫ মিনিট | half dot |
| > 20 min | `signal` | `chalk` | ~45 min | ~৪৫ মিনিট | hollow dot |
| Closed | `mirror` + 1px `line` | `slate` | Closed | বন্ধ | slash |
| Stale data | `mirror` + dashed `line` | `slate` | Last seen 2h ago | ২ ঘণ্টা আগে | dashed |

Colour-blind users, direct sunlight, and a cracked screen all break a colour-only signal. Every
badge carries text and a shape.

---

## 3. Typography

Two families. One idea.

```ts
// app/fonts.ts
import { Anek_Bangla, Space_Mono } from 'next/font/google'

export const anek = Anek_Bangla({
  subsets: ['bengali', 'latin'],
  axes: ['wdth'],                 // ← the whole typographic concept lives on this axis
  weight: ['400', '500', '700'],
  variable: '--font-anek',
  display: 'swap',
})

export const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-space',
  display: 'swap',
})
```

**The concept:** display and body are the *same* typeface at different widths. Headings are
Anek Bangla condensed (`font-stretch: 75%`) and heavy; body is the same face at normal width.
That is exactly how a hand-painted signboard works — the letters don't change, they get squeezed
to fit the board. It also means one font family covers Bangla and Latin with no fallback jump,
and it keeps the font payload under ~150 KB, which matters on mobile data.

Numerals are the exception. **Space Mono 700 is reserved for token numbers, wait minutes, and
prices** — the printed-receipt voice. It appears nowhere else. That restriction is what makes it
read as a signature instead of a font choice.

### Scale

| Role | Class | Size / leading | Face |
|---|---|---|---|
| Wait number (hero) | `.t-wait` | `clamp(2.75rem, 12vw, 4.5rem)` / .85 | token |
| Serial number | `.t-serial` | 2rem / 1 | token |
| Screen title | `.t-h1` | 1.5rem / 1.15, wdth 75, wght 700 | display |
| Section head | `.t-h2` | 1.125rem / 1.2, wdth 85, wght 700 | display |
| Body | `.t-body` | 0.9375rem / 1.5, wght 400 | body |
| Label / meta | `.t-meta` | 0.8125rem / 1.35, wght 500, tracking .01em | body |
| Price / time | `.t-num` | inherit, `font-variant-numeric: tabular-nums` | token |

Set `font-variant-numeric: tabular-nums` globally on anything that updates live, or the layout
will jitter every poll.

### Bangla numerals

When locale is `bn`, render digits as `০১২৩৪৫৬৭৮৯` via `toBnDigits(n)` in `lib/utils/i18n.ts`.
Keep Latin digits in the owner dashboard (faster to scan while working) and Bangla digits on
customer-facing tickets. Ship `en` first, `bn` toggle in phase 4 — but wrap every string in the
dictionary from day one, because retrofitting is miserable.

---

## 4. The signature component: `SerialTicket`

One component, three variants. Perforation is a real CSS edge, not an image.

```
variant="stub"  → row on the wait board / in a list
variant="full"  → the customer's live token after booking
variant="board" → the owner's now-serving counterpart, dark
```

```css
/* the perforated edge — 8px notches punched out of the left side */
.ticket {
  position: relative;
  background: var(--color-chalk);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-ticket);
  padding-left: 1.25rem;
}
.ticket::before {
  content: "";
  position: absolute; inset-block: 6px; left: 6px; width: 6px;
  background-image: radial-gradient(circle at 3px 3px,
    var(--color-mirror) 3px, transparent 3.5px);
  background-size: 6px 12px;
  background-repeat: repeat-y;
}
```

`variant="board"` swaps `--color-chalk` → `--color-ink` and the notch fill → `#000`, so the
owner's torn-off half reads as the physical counterpart of the customer's stub. Same component,
inverted. That relationship is the one thing users should remember about this app.

### Motion — exactly one orchestrated moment

When `nowServingSerial` changes, the numeral flips like a mechanical counter: the outgoing digit
rotates out on `rotateX(-90deg)`, the incoming rotates in, 260 ms, `cubic-bezier(.2,.8,.2,1)`.
Nothing else in the app animates except the standard 150 ms colour/opacity transitions on
interactive states and skeleton shimmer.

```css
@media (prefers-reduced-motion: reduce) {
  .flip * { animation: none !important; transition: none !important; }
}
```

No scroll reveals, no staggered card entrances, no parallax. Motion here means "the queue moved,"
and if everything moves, nothing means anything.

---

## 5. Screens

### 5.1 Customer home — the wait board (`/home`)

The one screen that has to be perfect.

```
┌──────────────────────────────────────────┐
│ NextChair            [◐ bn]  [◉ profile] │  sticky, 56px, chalk, 1px bottom line
├──────────────────────────────────────────┤
│ Near Bashundhara · 3 km        [change]  │  ← area name, not coordinates
│ ┌─Soonest─┐ ┌Nearest┐ ┌Cheapest┐ ┌ Map ┐ │  scrollable chips; Soonest selected
├──────────────────────────────────────────┤
│ ╎┊ Shukhi Hair Studio                    │  ← SerialTicket variant="stub"
│ ╎┊ Bashundhara C-Block · 400 m           │
│ ╎┊ ┌──────────┐                          │
│ ╎┊ │  FREE    │  2 of 3 chairs open      │  enamel fill, chalk text
│ ╎┊ └──────────┘  Haircut ৳250            │
│ ╎┊                          [ Book now ] │
├──────────────────────────────────────────┤
│ ╎┊ New Look Gents Parlour                │
│ ╎┊ Jamuna Future Park · 1.1 km           │
│ ╎┊ ┌──────────┐                          │
│ ╎┊ │  ~20     │  min · 4 waiting         │  ← .t-wait, Space Mono, amber fill
│ ╎┊ │  MIN     │  Haircut ৳180            │
│ ╎┊ └──────────┘                          │
│ ╎┊              [ Join queue ] [ Details]│
├──────────────────────────────────────────┤
│ ⌄ Closed now (4)                         │  collapsed group, never interleaved
└──────────────────────────────────────────┘
```

Rules:
- The wait number is the largest thing on the row. Everything else is meta.
- Distance in metres under 1 km, one decimal km above. Never "0.4 km".
- Never show a number you can't stand behind: `confidence: 'stale'` → the badge becomes
  *"Last seen 2h ago"* in dashed slate, and the CTA becomes "Call shop" with a `tel:` link.
- Location: ask on first use with an explanation *before* the browser prompt ("We use your
  location to sort salons by how soon you'd be done"). On denial, fall back to an area picker —
  never a dead end, never a nag on every visit.
- Poll every 20 s while the tab is visible. Pause on `visibilitychange`. Never a loading spinner
  on refresh — update numbers in place.

### 5.2 Salon page (`/salon/[slug]`)

```
┌──────────────────────────────────────────┐
│ ← [ cover 16:9, next/image, priority ]   │
│                                          │
│ Shukhi Hair Studio                       │  .t-h1
│ ┌────────┐ Bashundhara C-Block · 400 m   │
│ │ FREE   │ Open till 10:00 PM            │
│ └────────┘ ★ 4.6 (38)                    │
│                                          │
│ NOW SERVING                              │  .t-meta, tracking
│ ┌ ╎┊ ────────────────────────────┐       │
│ │ ╎┊  #14        3 waiting       │       │  ticket variant="stub", flip on change
│ └ ╎┊ ────────────────────────────┘       │
│                                          │
│ SERVICES                                 │
│ ┌──────────────────────────────────────┐ │
│ │ ☐ Haircut            30 min    ৳250  │ │  tap row = select, 48px min
│ │ ☑ Beard trim         15 min    ৳120  │ │
│ │ ☐ Head massage       20 min    ৳200  │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ [ contact · hours · map · reviews ]      │  tabs, map lazy-loaded on tab open
├──────────────────────────────────────────┤
│ 1 service · 15 min · ৳120  [ Continue ]  │  sticky bottom bar, appears on select
└──────────────────────────────────────────┘
```

### 5.3 Booking (`/salon/[slug]/book`)

Three steps, one screen each, no wizard chrome beyond a 3-dot progress row.

```
Step 2 of 3 — pick a time
  Today  Tue 19  Wed 20  Thu 21          ← 7 day chips
  ┌────────────────────────────────────┐
  │ MORNING                            │
  │ [10:00] [10:15] [10:30] [11:00]    │  ← slot pills, 44px, tabular
  │ AFTERNOON                          │
  │ [2:00]  [2:30]  [3:15]             │
  └────────────────────────────────────┘
  No morning slots left today.            ← empty state = a fact + a next action
  [ See tomorrow ]  [ Join walk-in queue ]
```

Confirm step shows the recomputed server-side total. If the Server Action returns `SLOT_TAKEN`:
toast *"That slot just got taken. Here's what's still open."*, refetch, and highlight the nearest
alternative time. Never a generic "Error".

### 5.4 The live ticket (`/serial/[id]`) — the payoff screen

```
┌──────────────────────────────────────────┐
│ ╎┊                                       │  ticket variant="full"
│ ╎┊   SHUKHI HAIR STUDIO                  │
│ ╎┊   ─────────────────────────────       │
│ ╎┊   YOUR SERIAL                         │
│ ╎┊                                       │
│ ╎┊        1 7                            │  .t-wait, Space Mono 700
│ ╎┊                                       │
│ ╎┊   NOW SERVING  14                     │  ← flips when the shop taps Done
│ ╎┊   ABOUT 25 MIN AWAY                   │
│ ╎┊   ─────────────────────────────       │
│ ╎┊   Haircut + Beard trim      ৳370      │
│ ╎┊   Today, 4:30 PM · Chair 2            │
│ ╎┊   Pay at the shop                     │
│ ╎┊                                       │
│ ╎┊   [ Get directions ]  [ Call shop ]   │
│ ╎┊   [ Cancel booking ]                  │  quiet, text-only, confirm dialog
└──────────────────────────────────────────┘
```

When `nowServing === yourSerial`: the ticket border becomes 2px `enamel`, the header reads
**"Your turn — go in"** / **"আপনার পালা"**, and that is the only time the app is allowed to
vibrate (`navigator.vibrate(200)`, guarded).

### 5.5 Owner today board (`/dashboard/today`) — dark, two buttons

```
┌──────────────────────────────────────────┐  bg: ink. This screen is a BOARD.
│ Shukhi Hair Studio      [ OPEN ●───]     │  master switch, top-right, always visible
│ Mon 17 Aug · 6 done · ৳1,840             │
├──────────────────────────────────────────┤
│ CHAIR 1 — Rakib                          │
│ ╎┊ #14  Karim · Haircut · 30 min         │  ticket variant="board"
│ ╎┊ started 4:02 PM · 12 min in           │
│ ╎┊ ┌──────────────┐ ┌──────────────┐     │
│ ╎┊ │     DONE     │ │   No-show    │     │  64px tall. Two actions. That's it.
│ ╎┊ └──────────────┘ └──────────────┘     │
├──────────────────────────────────────────┤
│ CHAIR 2 — Sohel            idle 8 min    │
│ ╎┊ Next: #15 Nasir · 4:30 PM             │
│ ╎┊ ┌────────────────────────────────┐    │
│ ╎┊ │            START               │    │  enamel fill, full width
│ ╎┊ └────────────────────────────────┘    │
├──────────────────────────────────────────┤
│ WAITING (3)                              │
│ #16 Jony · Haircut          ~4:55 PM     │
│ #17 Rifat · Cut+Beard       ~5:20 PM     │
│ ⋯                                        │
│ [ + Add walk-in ]                        │
└──────────────────────────────────────────┘
```

Why dark and why only two buttons: this screen gets glanced at from three metres away between
customers, by someone holding scissors. Every tap it demands that isn't `Start` or `Done` is a
tap that won't happen — and if those taps don't happen, the customer-facing wait numbers are
fiction. **Minimum tap target on owner screens: 56px. On the today board: 64px.**

`+ Add walk-in` opens a sheet with name + service chips + `Add` — three taps, no keyboard for
the service.

### 5.6 Owner services (`/dashboard/services`)

Inline editing, no modal per field. Each row: name, duration stepper, price stepper, active
toggle. "Remove" sets `isActive = false` and the row moves to a collapsed **Hidden services**
group with an `Undo` — because a real delete would corrupt past appointments (see blueprint §11).
Say so in the UI: *"Hidden from customers. Past bookings keep their record."*

---

## 6. Component inventory

**shadcn (restyled):** button, input, label, select, dialog, sheet, tabs, badge, skeleton,
sonner (toasts), switch, checkbox, dropdown-menu, alert-dialog, calendar, popover.

**Custom (build these):**

| Component | Job |
|---|---|
| `SerialTicket` | the signature — 3 variants (§4) |
| `WaitBadge` | fill + text + shape from `LiveStatus` (§2 table) |
| `NowServing` | numeral with flip animation, `aria-live="polite"` |
| `SalonStubRow` | wait board row |
| `ServicePicker` | multi-select with running total in a sticky bar |
| `SlotGrid` | day chips + time pills grouped morning/afternoon/evening |
| `ChairCard` | owner board chair with Start / Done |
| `LocationGate` | permission explainer → prompt → area-picker fallback |
| `PinDropMap` | Leaflet, dynamic ssr:false, draggable marker, "Use my location" |
| `OpenSwitch` | the owner master switch, optimistic with rollback |
| `EmptyState` | icon + one fact + one action |

**Button hierarchy — four, no more:** `primary` (enamel fill), `secondary` (ink outline),
`ghost` (text), `destructive` (signal, always behind a confirm).

---

## 7. Copy

Rules, in order of how often they get broken:

1. **Name things by what the person controls**, never by how the system works.
   *"Salon closed"* not *"isOpenNow = false"*. *"Hidden services"* not *"Soft-deleted"*.
2. **A button says what happens.** `Book now`, `Start`, `Done`, `Add walk-in`, `Save changes` —
   never `Submit`, never `OK`.
3. **The verb survives the whole flow.** `Book now` → toast `Booked` → list header `Booked`.
4. **Errors state what happened and what to do. They don't apologise.**
   - ✗ "Oops! Something went wrong."
   - ✓ "That slot just got taken. Here's what's still open."
   - ✓ "Location is off. Pick your area instead."
   - ✓ "Add at least one service before you publish."
5. **Empty screens are invitations.** *"No bookings yet. Find a salon near you → "*
6. **Sentence case everywhere.** ALL CAPS only for the ticket's printed labels (`YOUR SERIAL`,
   `NOW SERVING`) — that's the receipt voice, and it stays inside the ticket.
7. **Never promise a time you can't keep.** `~20 min`, always with the tilde. `About 25 min away`.

### Dictionary seed (`lib/i18n/{en,bn}.ts`)

| key | en | bn |
|---|---|---|
| `status.free` | Free now | এখনই ফাঁকা |
| `status.wait` | ~{n} min | ~{n} মিনিট |
| `status.closed` | Closed | বন্ধ |
| `ticket.serial` | Your serial | আপনার সিরিয়াল |
| `ticket.nowServing` | Now serving | এখন চলছে |
| `ticket.yourTurn` | Your turn — go in | আপনার পালা |
| `ticket.payAtShop` | Pay at the shop | দোকানে পেমেন্ট |
| `cta.bookNow` | Book now | বুক করুন |
| `cta.joinQueue` | Join queue | সিরিয়াল নিন |
| `owner.start` | Start | শুরু |
| `owner.done` | Done | শেষ |
| `owner.addWalkin` | Add walk-in | নতুন কাস্টমার |
| `chairs.open` | {n} of {m} chairs open | {m}টির মধ্যে {n}টি চেয়ার ফাঁকা |

---

## 8. Quality floor (not optional, not announced)

- **Mobile-first.** Design at 360px, then 768, then 1024. The owner board also has to work on a
  landscape tablet.
- **Tap targets:** 44px customer, 56px owner, 64px on the today board.
- **Focus visible:** `outline: 2px solid var(--color-ink); outline-offset: 2px` on every
  interactive element. Never `outline: none` without a replacement.
- **Contrast:** body text ≥ 4.5:1, large text ≥ 3:1. Verify amber and signal fills against their
  text colour, not against white.
- **`prefers-reduced-motion`** kills the flip and the shimmer.
- **`aria-live="polite"`** on `NowServing` and on the wait-board list container, so a screen
  reader announces "now serving 15" when it changes — and nothing else, so it isn't chatty.
- **Skeletons, not spinners** — the DB scales to zero, so the first request after idle is slow.
  Match the skeleton to the real layout so nothing shifts.
- **`next/image`** for every photo, `priority` on the salon cover only.
- **No map on first paint.** Leaflet loads when the Map chip or the map tab is tapped.
- **Perf budget:** LCP under 2.5 s on throttled 3G; fonts under ~150 KB; the `/home` route's
  first load JS under 200 KB. If a dependency breaks the budget, the dependency loses.

---

## 9. Before you call a screen done

- [ ] 360px wide, no horizontal scroll, nothing clipped
- [ ] Every state built: loading skeleton, empty, error, and the stale/offline case
- [ ] Keyboard: tab through, focus visible, Esc closes sheets and dialogs
- [ ] Bangla strings pulled from the dictionary — no hardcoded English in JSX
- [ ] Live numbers use tabular figures and don't shift the layout on poll
- [ ] Only one thing on the screen is shouting
- [ ] Chanel test: remove one thing. Is it better? Then leave it removed.
