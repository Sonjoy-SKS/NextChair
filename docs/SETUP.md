# Running NextChair

From a folder on your desk to a working app. **About five minutes**, most of it `npm install`.

Written to be followed literally. Every step says what to run, what you should see, and what it
means when you see something else.

> **Deploying it to the internet is a separate guide:** [`DEPLOY.md`](DEPLOY.md).
> Get it running here first — if it does not work on your machine, deploying only adds variables.

---

## 1. What you need

**[Node.js 20 or newer](https://nodejs.org).** That is the entire list.

```bash
node -v
```

If that prints `v20.x` or higher you are ready.

**There is no database to install, sign up for, or configure.** Locally the app runs a complete
PostgreSQL 18 *inside its own process* (PGlite) and keeps it in a folder called `.data/`. No
Docker, no connection string, no account, no card.

---

## 2. Install and run

Four commands. Run them from inside the project folder.

```bash
npm install
cp .env.example .env.local
npm run setup
npm run dev
```

**On Windows PowerShell**, the second line is:

```powershell
copy .env.example .env.local
```

Then open **<http://localhost:3000>**.

### What each command did

| Command | What happened |
|---|---|
| `npm install` | Downloaded dependencies into `node_modules/`. Takes the longest. |
| `cp .env.example .env.local` | Your local settings. **The defaults work as-is — you do not need to edit anything.** |
| `npm run setup` | Created the database, applied the schema, and filled it with demo data. |
| `npm run dev` | Started the app. Leave this running; it reloads when you edit a file. |

`npm run setup` should print this, and **the last line is the one that matters**:

```
▸ database: pglite:.data/nextchair
  ✓ extensions   000_extensions.sql
  ✓ tables       lib/db/migrations
  ✓ constraints  999_constraints.sql
  ✓ verified     appointments_no_overlap is present
Seed complete
```

`appointments_no_overlap` is the database constraint that makes it physically impossible to book
two people into the same chair at the same time. The migration deliberately **fails** if it is
missing, because without it the app looks fine and quietly double-books under load.

---

## 3. Log in

Three accounts are already created. The password is **`demo1234`** for all three.

| Role | Email | Lands on |
|---|---|---|
| **Customer** | `customer@demo.test` | `/home` — the live wait board |
| **Salon owner** | `owner@demo.test` | `/dashboard/today` — the Start / Done board |
| **Admin** | `admin@demo.test` | `/admin/salons` — approve and moderate salons |

There is also a language switch (**EN / বাং**) in the header and on the profile screen. The whole
app is translated — all 860+ strings, not just the marketing page.

---

## 4. The two minutes that show you the product

Everything else is scaffolding for this loop. You need two browser windows — a normal one and a
private/incognito one, so the two logins do not fight over the same session.

1. **Normal window** — log in as `customer@demo.test`. You land on the wait board, sorted by *how
   soon you would be done*, not alphabetically.
2. Open any salon, pick a service, and book a time. You get a **serial number**. Leave that page open.
3. **Private window** — log in as `owner@demo.test`. Open `/dashboard/today`, the dark board.
4. Tap **Start**, then **Done**.
5. **Watch the customer window.** Within about 20 seconds, with no refresh, the `NOW SERVING`
   numeral flips, the wait drops, and the board re-ranks.

That loop is the product. The rest is there to make that number true.

---

## 5. Three things that will bite you

All three come from the same fact: **PGlite is a database living inside the app process, in the
`.data/` folder.** That is what makes setup free and instant, and it has exactly three consequences.

### ① Only one thing can use the database at a time

Stop `npm run dev` **before** running `npm run seed` or `npm run db:reset`. Otherwise the second
process cannot take the lock on `.data/` and fails.

```bash
# Ctrl-C to stop the dev server first, then:
npm run db:reset
npm run dev
```

### ② Never force-kill the server

Closing the terminal window, End Task in Task Manager, or `kill -9` while the app is running can
leave the database in a broken state. Every query then fails with:

```
RuntimeError: Aborted(). Build with -sASSERTIONS for more info.
```

It looks like a catastrophic code bug. It is not. **Fix:**

```bash
npm run db:reset
```

Always stop the server with **Ctrl-C** in its own terminal.

### ③ Never run two servers at once

Do not run `npm run dev` and `npm run start` together, or two `npm run dev` in two terminals. They
each open their **own copy** of the database, so changes you make in one are invisible in the
other — which looks exactly like "saving is broken."

If port 3000 is busy, Next.js will offer to use 3001. **Do not accept it** unless you also change
`BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` in `.env.local` to match — logging in will fail
otherwise, because the sign-in origin will not be one the app trusts. Just free port 3000 instead.

---

## 6. Starting over

Wipes the database and rebuilds it with fresh demo data. Safe to run any time. **Stop the dev
server first.**

```bash
npm run db:reset
```

Use it whenever the data gets messy, something looks corrupted, or you just want the demo clean
again.

---

## 7. All the commands

```bash
npm run dev          # development server, reloads on save
npm run build        # production build
npm run start        # serve the production build (run build first)

npm run setup        # db:migrate + seed — the one you ran above
npm run db:reset     # delete .data/, then migrate + seed
npm run db:migrate   # extensions → tables → constraints
npm run seed         # demo salons, accounts and history
npm run db:studio    # browse the database in a GUI
npm run db:generate  # regenerate migrations after editing lib/db/schema.ts

npm run test         # 165 tests
npm run typecheck    # TypeScript, no emit
npm run lint         # ESLint
```

`setup:remote`, `db:migrate:remote` and `seed:remote` are identical to the plain versions except
they ignore `.env.local`. They exist for pointing at a hosted database — see [`DEPLOY.md`](DEPLOY.md).

---

## 8. If something goes wrong

| What you see | What it means | Fix |
|---|---|---|
| `RuntimeError: Aborted()` | The database was force-killed while open | `npm run db:reset` |
| A lock error on `.data/` | Two processes want the database | Stop the dev server, then re-run |
| Saving seems to do nothing | Two servers running, each with its own database copy | Stop all of them, start one |
| "Could not sign you in" with the right password | App is on a port that does not match `.env.local` | Free port 3000, or update both URL variables |
| Page loads but no salons | The seed did not run | Stop the server, `npm run setup` |
| `node: command not found` | Node.js is not installed or not on PATH | Install Node 20+, reopen the terminal |
| Images do not load | Only Unsplash and Vercel Blob hosts are allowed, on purpose | See `lib/image-hosts.ts` |

Still stuck? `npm run db:reset` fixes most local weirdness, and it is never destructive to
anything but demo data.

---

## 9. Where to go next

| I want to… | Read |
|---|---|
| **Put it on the internet** | [`DEPLOY.md`](DEPLOY.md) — Vercel + a free Neon database, step by step |
| Understand why the code is shaped this way | [`00-BLUEPRINT.md`](00-BLUEPRINT.md) |
| Change anything visual | [`01-DESIGN-SYSTEM-V2.md`](01-DESIGN-SYSTEM-V2.md) |
| Know the rules the code follows | [`../CLAUDE.md`](../CLAUDE.md) |

**Do not improvise the deployment.** The environment variables have one ordering trap in them and
the guide walks you around it.
