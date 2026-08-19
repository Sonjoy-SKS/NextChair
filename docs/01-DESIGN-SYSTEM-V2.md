# NextChair — Design System v2 ("Live Luxe")

> **This supersedes `01-DESIGN-SYSTEM.md` §2–§4 and §6, by explicit decision on 2026-08-18.**
> v1 was deliberately austere: six colours, one animation, no decoration. The brief changed —
> the product now needs to read as a professional, contemporary booking platform.
> v1 remains the reference for **copy** (§7) and the **quality floor** (§8–§9). Those still bind.

## 0. What survived, and why

Three things from v1 were the good parts. They are non-negotiable in v2:

1. **The wait number is the loudest thing on any row.** The product is a wait board first.
2. **`SerialTicket` is the signature object.** The perforated edge stays a real CSS edge.
3. **Status is never colour alone.** Every state badge carries fill + text + a shape cue.
   Colour-blind users, direct sunlight and cracked screens all defeat colour-only signals.

Everything else — the six-colour cap, the single-animation rule, the flat surfaces — is retired.

---

## 1. Colour

Authored in **OKLCH**, in `app/globals.css` under `@theme`. Perceptually uniform, so gradients
never sag through a muddy middle the way sRGB interpolation does.

**Token names are stable.** Values were retuned; names did not change, so existing components
keep compiling. New capability is additive.

| Token | Role |
|---|---|
| `ink` / `ink-soft` / `ink-raised` | headings; dark surfaces; owner board ground |
| `slate` / `slate-soft` | muted body text; placeholder |
| `line` / `line-soft` | hairlines; inner dividers |
| `mirror` / `mirror-deep` | page ground; recessed wells |
| `chalk` | card surface (now pure white) |
| `enamel` / `enamel-ink` / `enamel-soft` / `enamel-lift` | brand fill; brand text; tint wash; brand on dark |
| `violet` / `violet-soft` / `orchid` | **gradient partners only** — never a flat fill |
| `amber` / `amber-ink` / `amber-soft` | short wait |
| `signal` / `signal-ink` / `signal-soft` | long wait, closed, destructive |

**Rules**

- `violet` and `orchid` appear *only* inside `--gradient-*` and glow shadows. A flat violet
  button is a bug.
- Never write a raw hex or `oklch()` literal in JSX. Tokens only.
- `*-soft` variants are tint washes for backgrounds behind `*-ink` text. Don't put white text
  on them.
- Status text colour is `amber-ink` / `signal-ink` / `enamel-ink`, **not** the base hue —
  the base hues fail 4.5:1 against white.

### Composite values (`:root`, not `@theme`)

`--gradient-brand` · `--gradient-warm` · `--gradient-signal` · `--gradient-ink` ·
`--gradient-sheen` · `--mesh-hero` · `--glass-bg` / `--glass-border` / `--glass-blur`

Use via `style={{ background: 'var(--gradient-brand)' }}` or the `.glass` / `.mesh` / `.bento`
utility classes.

---

## 2. Surfaces

Four surface treatments. Pick one per element; never stack them.

| Class | Use for |
|---|---|
| `.bento` | the default content tile — white, `--radius-tile` (26px), hairline, soft shadow |
| `.glass` | overlays *on top of* imagery or mesh: sticky headers, floating bars, stat cards on a hero |
| `.glass-dark` | the same, on the owner board or any `ink` ground |
| `.ticket` | the signature. Salon rows, live tickets, owner chair cards |

**Glass only works over something structured.** A `.glass` panel on a flat `mirror` background
looks like a mistake. Put `.mesh` or a photograph behind it or use `.bento` instead.
`backdrop-filter` is expensive on the low-end Android this product targets — `globals.css` ships
an opaque `@supports` fallback, so don't add your own.

**Elevation scale:** `--shadow-xs` → `sm` → `lift` → `md` → `lg`, plus `--shadow-glow`
(brand halo, reserved for the "your turn" state) and `--shadow-inset` (top sheen).
Use `.sheen` for the lit-from-above hairline on dark or gradient surfaces.

---

## 3. Radius

`--radius-field` 12px (inputs) · `--radius-ticket` 14px · `--radius-card` 20px ·
`--radius-tile` 26px (bento) · `--radius-pill`.

2026 rounding is generous. Nothing in the app should be square except the perforation notches.

---

## 4. Type

Unchanged concept — display and body are **the same face at different widths**, which is how a
hand-painted signboard works. Two new steps on top for hero surfaces.

`.t-hero` (marketing h1) · `.t-display` (section heads) · `.t-wait` (the number) ·
`.t-serial` · `.t-h1` · `.t-h2` · `.t-lead` (hero subcopy) · `.t-body` · `.t-meta` ·
`.t-print` (ALL-CAPS receipt voice, tickets and eyebrows only) · `.t-num` (tabular) ·
`.t-gradient` (gradient-filled text — hero words and headline numerals **only**).

Space Mono stays reserved for numerals. That restriction is what makes it read as a signature.

---

## 5. Motion

Import every primitive from `@/components/motion`. Do not call `motion/react` directly in a
feature component, and do not hand-roll `useReducedMotion` — every primitive already checks it.

| Primitive | Use for |
|---|---|
| `<Reveal>` | scroll-triggered entrance. Marketing sections, long pages |
| `<Stagger>` / `<StaggerItem>` | lists dealt one at a time. Wait board, services, admin rows |
| `<CountUp>` | any number that changes — wait minutes, serial, totals, stats |
| `<LiftCard>` | hover/press response on card-like tap targets |
| `<Pressable>` | press feedback on non-`Button` controls (chips, tiles) |
| `<PageTransition>` | route content fade-in |
| `<Collapse>` | height disclosure — "Closed now" group, filter panels |

CSS-only helpers for server components: `.rise`, `.scale-in`, `.lift`, `.pulse-live`,
`.float`, `.shimmer`. Set `--stagger` inline for per-item delay.

**Rules**

- **Transform and opacity only.** Animating `height`, `top`, or `box-shadow` in a list drops
  frames on a mid-range Android. `<Collapse>` is the one sanctioned exception.
- Stagger step `0.06s`, cap the visible run at ~8 items — beyond that the last row feels broken.
- The **now-serving flip** is still the emotional peak. Nothing else may be more dramatic.
- Never animate a number with a spring. Wait minutes are data; overshoot shows a figure that
  isn't true. `<CountUp>` ramps and lands.
- Motion must never gate content: an entrance animation starts from `opacity: 0`, so if JS
  fails the row must still render. Prefer CSS `.rise` on server-rendered content.

---

## 6. Imagery

- Salon covers come from the DB (`coverImageUrl`); Unsplash and Vercel Blob hosts are already
  allowed in `next.config.ts`.
- `next/image` always. `priority` on the salon cover and the marketing hero only.
- Every image needs a real `alt`, or `alt=""` when purely decorative.
- Always ship a gradient placeholder behind a cover so a slow image doesn't flash white.
- No stock photos of smiling people in headsets. Salon interiors, tools, chairs, hands at work.

---

## 7. Quality floor — unchanged from v1 §8, still binding

360px first · tap targets 44 customer / 56 owner / 64 today-board · focus always visible ·
body text ≥ 4.5:1 · `prefers-reduced-motion` kills every animation · `aria-live="polite"` on
`NowServing` and the wait-board list · skeletons not spinners · all strings from
`lib/i18n/en.ts` · four states per screen: **loading, empty, error, stale/offline**.

---

## 8. Before you call a screen done

- [ ] 360px wide, no horizontal scroll, nothing clipped
- [ ] Loading skeleton, empty, error, and stale/offline states all exist
- [ ] Keyboard: tab through, focus visible, Esc closes sheets and dialogs
- [ ] No hardcoded English in JSX — every string via `t()`
- [ ] No raw hex, no `oklch()` literal, no `any`
- [ ] Live numbers use tabular figures and don't shift layout on poll
- [ ] Reduced-motion tested — content still fully visible
- [ ] Only one thing on the screen is shouting
