# HELLFACT

Club dashboard for the HELLFACT photography club: member timetables (08:30–22:00), missions, workload, task progress, monthly/weekly plans, equipment status, and push / LINE notifications.

Live: https://lfan0m3d.github.io/hellfact/

## Layout

| Path | What |
|---|---|
| `index.html`, `app.js`, `sw.js`, `manifest.json` | Static site served by GitHub Pages (`supabase.js` is the vendored supabase-js 2.118.0 UMD build) |
| `supabase/migrations/` | Database schema, row-level security, triggers, cron — in the order they were applied |
| `supabase/functions/notify` | Web-push sender: assignment, join-request and 07:00 deadline notifications |
| `supabase/functions/line-webhook` | LINE bot webhook (group summary, replies to "งาน") |
| `tests/` | `ui.test.mjs` (page tests, jsdom) and `rls.sql` (permission tests) |

## Access model

- Sign-up with email + password, then pick your name; an admin approves.
- Approved members read and edit everything; only admins delete.
- The very first account became admin; after that, sign-ups are always pending and the last admin cannot be removed.
- Emails are readable by admins only (`admin_emails()`).
- Secrets (VAPID keys, webhook secret, LINE credentials) live in `private.secrets`, never in this repo.

## Tests

```sh
npm install
npm test                      # page tests
psql "$DATABASE_URL" -f tests/rls.sql   # permission tests (runs in a transaction, rolls back)
```

## Deploying

- Site: push to `main`; GitHub Pages serves the repo root.
- Functions: `supabase functions deploy notify --no-verify-jwt` and `supabase functions deploy line-webhook --no-verify-jwt` (both check their own secrets).
