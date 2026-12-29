# Rivbend

Multi-tenant appointment booking for local service businesses. **Staging only.** Nothing here deploys to production, uses live Square keys, or submits to an app store until the owner types `APPROVED FOR PRODUCTION`.

| Folder | What it is |
| --- | --- |
| `apps/web` | Next.js: public booking, owner portal, admin, API |
| `apps/mobile` | Expo app for iOS and Android |
| `packages/db` | PostgreSQL schema, migrations, sample data, tenant isolation |
| `packages/shared` | Types, validation and time zone code used by every app |

## Test it on your computer

You need [Node.js 22.12 or later](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), running.

```
npm install
cp .env.example .env.local
npm run db:up
npm run db:migrate
npm run db:seed
npm run db:check
npm test
npm run dev
```

- `db:check` prints the sample shop's prices and bookings, then three lines that should say `PASS`.
- `npm test` should report no failures. One database test is skipped with the Docker login, because PostgreSQL never restricts a superuser.
- With `npm run dev` running, http://localhost:3000/api/health should show `{"status":"ok"}`.

`npm run db:seed` replaces the sample shop each time, so its dates stay current. `npm run db:down` stops the database and keeps the data.

## Test it on a Render staging database

1. In Render, create a PostgreSQL database named `rivbend_staging`, version 16 or later.
2. In `.env.local`, set `APP_ENV=staging`, `DATABASE_SSL=require`, and `DATABASE_URL` to the **External** Database URL.
3. Run `npm run db:migrate`, `npm run db:seed` and `npm run db:check`.

Keep `TEST_DATABASE_URL` pointed at the local database. `npm test` wipes it.

## Rules for code that touches the database

- Use `withTenant(db, tenantId, ...)` for anything done for one business. PostgreSQL then hides every other business's rows, even if a query forgets its filter.
- Use `withSystem(db, ...)` only for work with no single tenant: sign-in, slug lookup, verified webhooks, reminders, super-admin.
- A new table needs row-level security in its migration. A test fails if it is missing.
- To change the schema, edit `packages/db/src/schema.ts`, then run `npm run db:generate`.

## Additions to the original schema spec

- `staff_services.tenant_id`: lets the database refuse links between two businesses.
- `appointments.blocked_until`: end time plus buffer, used by the constraint that prevents double booking.
