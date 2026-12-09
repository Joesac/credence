# Credence Cloud API

Hono + Drizzle ORM + **MariaDB/MySQL** API for Credence cloud sync, designed to
run on a **cPanel host** via *Setup Node.js App* (Passenger) and *Cron Jobs*.

The Electron desktop app and its local SQLite database are unchanged: the
desktop keeps working fully offline and pushes rows to this API when online.

```
Electron desktop (local SQLite, source of truth)
        │  POST /api/sync/:table  (Bearer API_KEY)
        ▼
This API (Node + Hono + Drizzle)
        │  mysql2 pool
        ▼
MariaDB 11.4  (cPanel "MySQL Databases")
        ▲
cPanel cron ── GET /api/cron/notifications (Bearer NOTIFICATIONS_CRON_SECRET)
```

## Requirements

- Node.js 18+ (cPanel's *Setup Node.js App* provides it)
- MariaDB **10.6+** or MySQL **8.0+** — required for `FOR UPDATE SKIP LOCKED`.
  cPanel's MariaDB **11.4** is the target and is fully supported.
- No PHP and no Cloudflare/Neon account is needed.

## Local development

### 1. Install dependencies

```bash
cd api
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` (see [Environment variables](#environment-variables)).

### 3. Start a database

Use an existing MariaDB/MySQL server, or run one with Docker:

```bash
docker run --name credence-mariadb -p 3307:3306 \
  -e MARIADB_ROOT_PASSWORD=devpassword \
  -e MARIADB_DATABASE=credence \
  -d mariadb:11.4
```

Then point `DATABASE_URL` at it, e.g.
`mysql://root:devpassword@127.0.0.1:3307/credence`.

> Create the database with `utf8mb4` / `utf8mb4_unicode_ci`. cPanel servers
> often default to `latin1` (cp1252), which corrupts non-ASCII names — the
> connection pool also pins `utf8mb4` explicitly.

### 4. Apply the schema

```bash
# Recommended for a fresh database: apply the generated SQL migration
npm run db:migrate

# Or push the Drizzle schema directly (dev only)
npm run db:push
```

Migrations live in `drizzle/`. `npm run db:generate` creates a new one after a
schema change.

#### Resetting an existing database

`db/create-schema.sql` drops every table and recreates it from `db/schema.ts`
with explicit `utf8mb4` charsets, then stamps `__drizzle_migrations` so
`db:migrate` has nothing pending. Use it when the database was created with
cPanel's `latin1` default: the generated `CREATE TABLE` statements did not pin
a charset, and converting afterwards means rewriting `char(36)` keys that
foreign keys point at (what `drizzle/0003` works around).

Run it through phpMyAdmin's *Import* tab. If the final `ALTER DATABASE` line is
refused, everything above it still applied — each `CREATE TABLE` pins its own
charset.

> Destructive: it drops the cloud-only tables (`notifications`,
> `notification_events`, `member_notification_prefs`,
> `member_push_subscriptions`). Re-sync afterwards by setting `is_synced = 0`
> on the seven local tables, then pressing *Sync Now*.

### 5. Run locally

```bash
npm run dev
```

The API listens on `http://localhost:3001` (override with `PORT`). Health check:
`curl http://localhost:3001/api/health`.

## Deploy to cPanel

### Current production deployment

| Item | Value |
|------|-------|
| API base URL | `https://api-credence.effervetech.com` |
| Health check | `https://api-credence.effervetech.com/api/health` |
| Application root | `/home3/efferve2/api-credence-app` |
| Subdomain document root | `/home3/efferve2/api-credence.effervetech.com` (only Passenger's `.htaccess`) |
| Startup file | `app.js` |
| Node.js | 24.x, Production mode |

Rules learned the hard way:

- **The app root must stay outside the document root.** Apache serves real
  files in a document root before Passenger runs, so putting the app there
  exposes `.env`, `src/`, and `drizzle/*.sql` over HTTP.
- **Use a subdomain, not a path.** A path such as
  `effervetech.com/credence/api` is swallowed by the WordPress rewrite in
  `public_html/.htaccess` before Passenger sees it.
- **The virtualenv is tied to the application root**
  (`~/nodevenv/<application-root>/<node-version>`). Changing the application
  root requires destroying and recreating the app; editing cannot relocate it.
- **Recreating the app clears its environment variables** — re-add all of them.
- **Delete `node_modules` before reinstalling** after moving the app root, or
  `.bin` shims keep pointing at the old venv path.
- After *Run NPM Install*, cPanel may report *"check availability of
  application has failed"* because it probes `/` and compares content types.
  The API answers `/` with a JSON 404, so this warning is expected and harmless.

### 1. Create the database and user

In cPanel → **MySQL® Databases**:

1. Create a database, e.g. `credence_sync`.
2. Create a user with a strong password.
3. Add the user to the database with **ALL PRIVILEGES**.
4. Note the full names — cPanel prefixes them with your account, e.g.
   `myaccount_credence_sync` / `myaccount_syncuser`.

Connection string:

```
DATABASE_URL=mysql://myaccount_syncuser:PASSWORD@127.0.0.1:3306/myaccount_credence_sync
```

Use `127.0.0.1` (or `localhost`) so traffic stays on the host.

### 2. Create the Node.js app

In cPanel → **Setup Node.js App** → *Create Application*:

- **Node.js version**: 18 or newer
- **Application root**: the folder you upload the API into
  (e.g. `credence-api`)
- **Application URL**: the subdomain/domain that will serve the API
- **Application startup file**: `app.js`
- **Environment variables**: add every key from
  [Environment variables](#environment-variables)

Then upload the API (Git, File Manager, or SFTP) and build it. Either:

```bash
# On the server, from the application root
npm install            # includes the TypeScript compiler
npm run build          # emits dist/
```

or build locally and upload `dist/`, `package.json`, `package-lock.json`,
`app.js`, and production `node_modules`, then run `npm ci --omit=dev` on the
server.

`app.js` simply loads the compiled entry point:

```js
require('./dist/src/server.js');
```

Finally click **Restart** in *Setup Node.js App*. Passenger sets `PORT`
automatically.

### 3. Schedule the notification processor

In cPanel → **Cron Jobs**, add a job every 2 minutes. Keep the secret out of
the command line by putting it in a protected script:

`~/credence-cron.sh` (chmod 700):

```bash
#!/bin/bash
curl -fsS -X GET \
  -H "Authorization: Bearer $NOTIFICATIONS_CRON_SECRET" \
  "https://api-credence.effervetech.com/api/cron/notifications"
```

Cron entry:

```
*/2 * * * * /home/myaccount/credence-cron.sh >/dev/null 2>&1
```

You can pass `?limit=100&batches=5` to drain faster. Runs may overlap safely:
claiming uses `FOR UPDATE SKIP LOCKED`.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | yes | `mysql://user:pass@host:port/dbname` |
| `API_KEY` | yes | Shared key the desktop app sends as a Bearer token |
| `JWT_SECRET` | yes | Secret for member JWT auth (mobile app) |
| `ONESIGNAL_APP_ID` | yes | OneSignal app ID (server-side only) |
| `ONESIGNAL_REST_API_KEY` | yes | OneSignal REST API key (server-side only) |
| `NOTIFICATIONS_CRON_SECRET` | recommended | Authorizes cron calls; falls back to `API_KEY` |
| `NOTIFICATIONS_MAX_ATTEMPTS` | no | Delivery attempts before `FAILED` (default `5`) |
| `DATABASE_POOL_SIZE` | no | mysql2 pool size (default `5`; keep it low on shared cPanel) |
| `PORT` / `HOST` | no | Listen port/host; Passenger sets `PORT` |

Generate secrets with `openssl rand -hex 32`.

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/health` | None | Health check + DB connectivity |
| POST | `/api/sync/:table` | Bearer | Upsert a batch of rows (max 100) |
| POST | `/api/auth/login` | None | Member login (account number + password) |
| POST | `/api/auth/refresh` | None | Refresh member access token |
| GET | `/api/members/me` | Member JWT | Member profile |
| GET | `/api/members/me/dashboard` | Member JWT | Dashboard totals |
| GET | `/api/members/me/deposits` | Member JWT | Paginated deposits |
| GET | `/api/members/me/deposits/:id` | Member JWT | Deposit detail |
| GET | `/api/members/me/withdrawals` | Member JWT | Paginated withdrawals |
| GET | `/api/members/me/withdrawals/:id` | Member JWT | Withdrawal detail |
| GET | `/api/members/me/loans` | Member JWT | Paginated loans |
| GET | `/api/members/me/loans/:id` | Member JWT | Loan detail |
| GET | `/api/members/me/loans/:id/repayments` | Member JWT | Loan repayments |
| PATCH | `/api/members/me/password` | Member JWT | Change mobile password |
| GET | `/api/members/me/notification-preferences` | Member JWT | Read push preferences |
| PATCH | `/api/members/me/notification-preferences` | Member JWT | Update push preferences |
| GET | `/api/members/me/notifications` | Member JWT | Paginated notifications |
| PATCH | `/api/members/me/notifications/:id/read` | Member JWT | Mark notification read |
| POST | `/api/members/me/notifications/subscriptions` | Member JWT | Register/refresh OneSignal subscription |
| DELETE | `/api/members/me/notifications/subscriptions/:subscriptionId` | Member JWT | Remove subscription (logout) |
| GET | `/api/cron/notifications` | Cron secret | Process pending events and dispatch to OneSignal |
| POST | `/api/admin/members/:id/mobile-password` | Bearer | Set one member's mobile password |
| POST | `/api/admin/members/mobile-passwords` | Bearer | Bulk-set mobile passwords |

### Sync request

```http
POST /api/sync/deposits
Authorization: Bearer <API_KEY>
Content-Type: application/json

{
  "rows": [
    { "id": "uuid", "transaction_id": "DEP-2026-0001", "member_id": "uuid", ... }
  ]
}
```

Every row must include a non-empty string `id`. Unknown columns are rejected.
Batches are capped at 100 rows.

### Sync response

```json
{
  "success": true,
  "syncedIds": ["uuid1", "uuid2"]
}
```

Retries are idempotent: rows are upserted with
`INSERT ... ON DUPLICATE KEY UPDATE`, keyed on the primary key `id`.

## Syncable tables

`users`, `members`, `deposits`, `withdrawals`, `loans`, `loan_repayments`,
`fund_distributions`, `notifications`.

Column names mirror the desktop SQLite schema and are part of the sync
contract. Do not rename them without updating the desktop app.

## Push notifications (transactional outbox)

Delivery is a transactional outbox so an OneSignal failure can never roll back
a persisted financial transaction.

1. Desktop sync upserts a deposit/withdrawal inside a database transaction.
2. In the **same transaction**, the API inserts one row into
   `notification_events` for each **newly created**, non-cancelled transaction.
   `UNIQUE (type, entity_id)` prevents duplicate events when sync is retried.
   A pre-`SELECT ... FOR UPDATE` distinguishes new rows from updates because
   MySQL has no `RETURNING`/`xmax`.
3. A cPanel cron calls `/api/cron/notifications`, which claims due events with
   `FOR UPDATE SKIP LOCKED`, checks member preferences, and dispatches to
   OneSignal via `include_aliases.external_id` + `target_channel: push`.
4. Transient failures (HTTP 429/5xx) are retried with exponential backoff up to
   `NOTIFICATIONS_MAX_ATTEMPTS`; other 4xx errors are permanent. Exhausted
   events are marked `FAILED`.

Statuses: `PENDING`, `PROCESSING`, `SENT`, `SKIPPED`, `FAILED`.

## MariaDB notes

- Session time zone is pinned to `+00:00`; columns use `datetime` (not
  `timestamp`) to avoid the 2038 limit. Compare with `UTC_TIMESTAMP()`.
- `JSON` is an alias for `LONGTEXT` in MariaDB; Drizzle serializes payloads to
  JSON text.
- `INSERT ... RETURNING` cannot be combined with `ON DUPLICATE KEY UPDATE`, so
  atomicity is handled by an explicit transaction instead.
- The connection charset is `utf8mb4` regardless of the server default.

## Schema management

```bash
npm run db:generate   # generate a migration from db/schema.ts
npm run db:migrate    # apply pending migrations
npm run db:push       # push schema directly (dev only)
npm run db:studio     # browse data with Drizzle Studio
```

## Tests

```bash
npm test
```

Unit tests run without a database. Integration/smoke testing against a real
MariaDB is described in the deployment checklist.

## Security notes

- `users.password` and `members.password` store **scrypt-salted hashes**; the
  desktop hashes before storing and syncs the hash.
- The API key and cron secret are compared with `timingSafeEqual`.
- Use HTTPS on the cPanel domain. Never expose `DATABASE_URL`,
  `ONESIGNAL_REST_API_KEY`, or secrets to clients.
- CORS is restricted to an explicit allowlist for browser origins. Non-browser
  clients (mobile, curl) send no `Origin` and bypass CORS. The packaged
  Electron app loads from `file://` and therefore sends `Origin: null`, which
  is allowlisted; data routes still require the Bearer API key.
