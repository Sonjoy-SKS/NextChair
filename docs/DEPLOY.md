# Deploying NextChair

From a project folder on your desk to a live URL on Vercel.

Written to be followed literally, in order, by someone who has not seen this codebase.
Every step says what to do, what you should see, and what it means if you see something else.

**Total time:** about 25 minutes, most of it waiting for builds.
**Total cost:** nothing. Every service used here has a permanent free tier and none asks for a card.

---

## 0. The one thing to understand first

This project can run against **two different databases**, and it picks between them by looking at
the shape of `DATABASE_URL`:

| `DATABASE_URL` | Driver | Where |
|---|---|---|
| `.data/nextchair` (a folder path) | **PGlite** — a full PostgreSQL 18 that runs *inside* the app | Your laptop |
| `postgresql://…` (a connection string) | **Neon** — a real Postgres server somewhere else | Vercel |

Locally you need no account and no setup: PGlite keeps the whole database in a folder.

**That folder is exactly why PGlite cannot be used on Vercel.** Vercel runs your code in a
container with a read-only filesystem that is thrown away between requests. There is nowhere for
the folder to live and nothing to write to it. The build would succeed and the site would then
come up empty or crash on every visit.

So: **local uses PGlite, deployment uses Neon.** Nothing in the code changes — only the
environment variable. Step 2 is where you create the Neon side.

---

## 1. Run it locally first

Do not skip this. If it does not work on your machine, deploying will only add variables.

**You need [Node.js 20 or newer](https://nodejs.org).** Check with `node -v`.

```bash
npm install
cp .env.example .env.local        # Windows PowerShell: copy .env.example .env.local
npm run setup                     # creates the database, then fills it with demo data
npm run dev
```

Open <http://localhost:3000>.

**Log in with any of these** (password `demo1234` for all three):

| Role | Email | Where it lands |
|---|---|---|
| Customer | `customer@demo.test` | `/home` — the wait board |
| Owner | `owner@demo.test` | `/dashboard/today` — the Start/Done board |
| Admin | `admin@demo.test` | `/admin/salons` |

> **PGlite is single-process.** Stop `npm run dev` before running `npm run seed` or
> `npm run db:reset`, or the second process cannot take the lock on the data folder.
> If you see a lock error, that is what happened.

**To wipe and start clean at any time:** `npm run db:reset`

---

## 2. Create the Neon database

**You have to do this part yourself** — it needs a real person to confirm an email address and
accept Neon's terms. It takes about two minutes.

1. Go to **<https://neon.com>** and click **Sign up**. Use GitHub sign-in — it is the fastest and
   means one less password.
2. Neon creates a project for you automatically. If it asks:
   - **Project name:** `nextchair`
   - **Postgres version:** 17 (any version 15+ is fine)
   - **Region:** pick the one closest to your users. For Bangladesh, `AWS ap-southeast-1
     (Singapore)` is the nearest.
3. You land on the project dashboard with a **Connection string** panel.
4. ⚠ **Turn ON the "Connection pooling" toggle**, then copy the string.

It looks like this — note the **`-pooler`** in the hostname:

```
postgresql://neondb_owner:npg_XXXXXXXX@ep-cool-name-12345678-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
```

**Why pooled matters:** every visit to your site starts a fresh serverless function that opens
its own database connection. Without the pooler you will exhaust Neon's connection limit under
even light traffic and pages will start failing with "too many connections". The pooled endpoint
is the same database — it just puts a connection manager in front. If your string does not
contain `-pooler`, go back and switch the toggle on.

**Keep this string somewhere safe. It contains the database password.** Never commit it, never
put it in a screenshot, never paste it into a chat.

---

## 3. Set up the database schema and demo data

Run this **from your own machine**, pointed at Neon. It creates the tables, the extensions, and
the constraints, then loads the 15 demo salons.

> **Use the `:remote` scripts.** They are identical to `npm run setup` except that they do not
> load `.env.local` at all, so the only `DATABASE_URL` in play is the one you just set. The
> normal scripts do work here — a variable set in your shell takes precedence over the env
> file — but that precedence is a Node implementation detail, and "which of my two
> `DATABASE_URL`s won?" is not a question you want to be asking while migrating a production
> database. The `:remote` scripts remove the question.

**Windows (PowerShell):**
```powershell
$env:DATABASE_URL="postgresql://...your pooled string..."
npm run setup:remote
```

**macOS / Linux:**
```bash
export DATABASE_URL="postgresql://...your pooled string..."
npm run setup:remote
```

You should see:

```
▸ database: neon:ep-cool-name-12345678-pooler.ap-southeast-1.aws.neon.tech/neondb
  ✓ extensions   000_extensions.sql
  ✓ tables       lib/db/migrations
  ✓ constraints  999_constraints.sql
  ✓ verified     appointments_no_overlap is present
Seed complete
```

**That fourth line is the one that matters.** `appointments_no_overlap` is the database
constraint that makes it physically impossible to book two people into the same chair at the
same time. If it is missing the migration deliberately fails, because the app would look fine
and silently double-book under load. Do not continue without it.

**If it fails:**

| Message | Cause |
|---|---|
| `getaddrinfo ENOTFOUND` | Connection string is wrong or truncated. Re-copy it. |
| `password authentication failed` | The string lost characters when copied. Re-copy the whole thing. |
| `terminating connection due to administrative command` | Neon scaled to zero while idle. Just run it again. |
| `permission denied to create extension` | You are on a restricted role. Use the `neondb_owner` string from the dashboard. |

---

## 4. Put the code on GitHub

The project folder you were given does **not** include `node_modules`, `.next` or `.data` —
those are generated, and `.gitignore` already excludes them.

```bash
git init
git add .
git commit -m "feat: NextChair"
```

Then create an **empty** repository at <https://github.com/new> — no README, no .gitignore,
no license, or the first push will conflict.

```bash
git remote add origin https://github.com/YOUR-USERNAME/nextchair.git
git branch -M main
git push -u origin main
```

**Before you push, confirm `.env.local` is not going with it:**

```bash
git status --short | grep env
```

This must print **nothing**. If `.env.local` appears, stop and check `.gitignore` — that file
holds your database password.

---

## 5. Deploy on Vercel

1. Go to **<https://vercel.com>** and sign in **with GitHub**.
2. **Add New… → Project**, then **Import** your `nextchair` repository.
3. Framework is auto-detected as Next.js. **Leave every build setting alone.**
4. **Do not deploy yet.** Open **Environment Variables** first and add these five:

| Name | Value |
|---|---|
| `DATABASE_URL` | your pooled Neon string from step 2 |
| `BETTER_AUTH_SECRET` | a fresh random secret — see below |
| `BETTER_AUTH_URL` | `https://placeholder.vercel.app` — corrected in step 6 |
| `NEXT_PUBLIC_APP_URL` | `https://placeholder.vercel.app` — corrected in step 6 |
| `CRON_SECRET` | another fresh random secret |

Generate each secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Run it **twice** and use different values for `BETTER_AUTH_SECRET` and `CRON_SECRET`. Never
reuse the value from `.env.example` — it is public, and anyone with it can forge a login session.

5. Click **Deploy** and wait about two minutes.

---

## 6. Fix the two URL variables — do not skip this

You could not know your site's address before it existed, so the two URL variables are still
placeholders. **Until you fix them, logging in will fail** with a message like "Could not sign
you in", even with the correct password. Better Auth refuses a sign-in whose origin it does not
recognise, and that check is what is currently rejecting you.

1. Copy your real URL from the Vercel dashboard, e.g. `https://nextchair-abc123.vercel.app`.
2. **Settings → Environment Variables**, and set **both** `BETTER_AUTH_URL` and
   `NEXT_PUBLIC_APP_URL` to that exact URL.
   - `https://`, no trailing slash, no path.
3. **Deployments → the latest one → ⋯ → Redeploy.**

Environment variables are read at build time, so an edit does nothing until you redeploy.

---

## 7. Check it works

Open your URL and walk all three roles. Password is `demo1234`.

- [ ] Landing page loads with the animated example board
- [ ] `customer@demo.test` → `/home` lists salons with live wait numbers
- [ ] Open a salon → pick a service → book → you get a serial number
- [ ] `owner@demo.test` → `/dashboard/today` → tap **Start**, then **Done**
- [ ] While logged in as the owner, the customer's serial page updates within ~20 seconds
- [ ] `admin@demo.test` → `/admin/salons` → open a salon → the detail page shows services, hours and the map

That fifth item is the product. It is the whole reason the app exists.

---

## 8. Afterwards

**Custom domain** — Vercel → Settings → Domains. After adding one, update `BETTER_AUTH_URL` and
`NEXT_PUBLIC_APP_URL` to the new address and redeploy, or logins break again for the same reason
as step 6.

**The daily cron** is already declared in `vercel.json` and runs at 02:00 Dhaka time. It only
does housekeeping — deleting notifications older than 60 days and sweeping abandoned rows.
Nothing the product depends on lives in it, because Vercel's Hobby plan allows only one cron run
per day. If `CRON_SECRET` is unset the route refuses to run at all, which is deliberate.

**Neon scales to zero** after about five minutes of no traffic, so the first request after a
quiet period takes an extra half-second while the database wakes. Every screen shows a skeleton
rather than a blank page. This is normal free-tier behaviour, not a bug.

**Updating the site:** `git push` to `main`. Vercel rebuilds automatically. You only need to
re-run migrations if the database schema changed.

---

## Troubleshooting

**"Could not sign you in" with the correct password**
`BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` do not exactly match the address in the browser bar, or
you edited them without redeploying. Go back to step 6.

**Pages load but no salons appear**
The seed did not reach Neon. Almost always because `npm run setup` was used instead of
`npm run setup:remote`, so `.env.local` overrode the connection string and your *local* database
got seeded. Re-run step 3.

**"too many connections" / intermittent 500s**
You are using the unpooled connection string. Get the one with `-pooler` in the hostname
(step 2, item 4), update `DATABASE_URL` in Vercel, and redeploy.

**Build fails on `@electric-sql/pglite`**
`serverExternalPackages` in `next.config.ts` keeps PGlite out of the bundle. Don't remove it.

**Everything worked, then the database looks empty**
Check `DATABASE_URL` in Vercel is the Neon string and not a folder path. A folder path silently
selects PGlite, which on Vercel gives you a fresh empty database on every cold start.

**Images do not load**
Only `images.unsplash.com` and Vercel Blob are allowed hosts — see `lib/image-hosts.ts`. This is
enforced deliberately: `next/image` throws at render time for an unlisted host, which would take
down the whole salon page rather than just the picture. To allow another host, add it there; the
form validation and `next.config.ts` both read that one list.

---

## What is not built

Stated plainly so nobody goes looking:

- **Online payment.** Deliberate — payment is cash at the shop.
- **SMS.** The real channel in Bangladesh, but it costs money and needs a gateway.
- **Email.** `RESEND_API_KEY` is accepted but nothing sends mail. In-app notifications work.
- **Cover image upload.** It is a URL field, not an upload. Vercel Blob is not wired up.
- **Banning users.** Admin can sign a user out of every device, but a true ban needs extra
  columns on the Better Auth `user` table and a migration.
- **Bangla is complete** — all 728 strings, switchable from the profile screen. One gap remains:
  stored notification text is written in English at the moment the event happens, because a
  notification row is a plain-text snapshot and the recipient's language is not known to the
  writer. Everything rendered live is translated.
