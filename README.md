# Paisafolio

A personal finance tracker: net worth, crypto, stocks (NEPSE included), gold, property,
bank balances, spending, debts, goals, bills and habits. Plain JavaScript with no build
step. It works offline and, with an account, on every device.

## Run it

```
python3 -m http.server 8899
```

Open `http://localhost:8899`. The site is static; the functions in `api/` need Vercel.
Without them the app falls back to public price sources, and everything else works.

## What is where

| Path | What it holds |
|---|---|
| `index.html` | All pages and sheets |
| `css/` | `base` (tokens), `ui` (shared parts), then one file per area |
| `js/` | One file per area, loaded in order, sharing one global scope; `boot.js` is last |
| `api/` | Prices, Folio, notifications, admin and the scheduled readings. `_*.js` are helpers |
| `schema.sql` | Every table, policy and function. Safe to run again after an update |
| `setup-snapshot.sql` | The two scheduled jobs |
| `android/` | The Android app; see `android/README.md` |
| `updates/` | Pictures for Settings, Update history |
| `DESIGN.md` | Colours, type, spacing and motion rules |

## Set up your own

1. Create a Supabase project and run `schema.sql` in its SQL editor.
2. Put the project's address and public (anon) key in `sb-config.js`. Row level security
   keeps every account to its own rows.
3. Import the repository in Vercel and add these environment variables:

| Variable | Needed for |
|---|---|
| `SUPABASE_URL` | Everything below |
| `SUPABASE_SERVICE_ROLE_KEY` | Notifications, the admin panel and scheduled readings |
| `CRON_SECRET` | Scheduled jobs and web push. A long random string: `openssl rand -hex 32` |
| `FIREBASE_SERVICE_ACCOUNT` | Instant notifications in the Android app (optional) |
| `ALLOWED_ORIGINS` | Other sites that may call `api/`, separated by commas (optional) |

4. Enable `pg_cron` and `pg_net` under Database, Extensions. Fill in the marked lines in
   `setup-snapshot.sql` and run it.
5. For the admin panel, set `role` to `admin` on your row in `profiles`.

Secrets belong in Vercel only. Anything in `js/`, `css/` or `index.html` is public.

## How it works

**Money.** Holdings come from replaying their entries at weighted average cost. Amounts are
stored in one base currency and shown in any other.

**Sync.** The device remembers what the account held at the last sync and compares both
sides with it, so changes made on two devices, online or not, are merged. Records are
marked as deleted; `purge_old_deleted()` clears old ones when you call it.

**Readings while the app is closed.** On each sync the app stores a recipe: every holding's
value and the exact price behind it. Every two hours `api/snapshot.js` reads the new price
and scales the value by it. It never sees names, notes or entries, and its reply holds only
counts.

**Folio.** Answers come from the keys an admin adds in Settings, Admin, Folio: several, from
any provider, tried in order. `api/_pool.js` locks them (AES-256-GCM, with a key made from the
server's own) before they reach the database, rests one that fails and counts each person's
questions. Changing `SUPABASE_SERVICE_ROLE_KEY` means entering them again. Anyone may add their
own key instead; it stays on the device and passes through `api/ai.js` without being stored.
A backup in the account is optional and is encrypted with a passphrase first.

**Sharing.** Another person can read something only after a Circle request is accepted
and the owner chooses what to share. That access is read-only.

**The look.** An admin changes colours, spacing, text size, motion, words, pages and
sections in Settings, Admin, and everyone gets it live.
