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
npm run setup
npm run db:up
npm run db:migrate
npm run db:seed
npm run db:check
npm test
npm run dev
```

- `db:check` prints the sample shop's prices and bookings, then three lines that should say `PASS`.
- `npm test` should report no failures. One database test is skipped with the Docker login, because PostgreSQL never restricts a superuser.
- With `npm run dev` running, open http://localhost:3000. The seed prints the sample logins: an owner, two staff, a customer and an admin.
- Without a Resend key, emails are printed in that terminal.

`npm run db:seed` replaces the sample shop each time, so its dates stay current. `npm run db:down` stops the database and keeps the data.

## Try the phone app

With `npm run dev` running, in a second terminal: `npm run dev:mobile`.

On a real phone, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env.local` to the staging address, or to `http://YOUR-COMPUTER-IP:3000`. Notifications, Sign in with Apple and booking links need a staging build made with `eas build --profile staging`, not Expo Go.

## Put it on Render staging

1. In Render, choose **New > Blueprint** and pick this repository. It reads `render.yaml`, which has staging services only. It uses only free plans, so the total should be $0.
2. Choose **Apply**. Render makes the secrets itself, sets up the database and adds the sample shop.
3. Open the `rivbend-staging` web service. Its address is at the top, and the password for the sample logins is `SEED_PASSWORD` under **Environment**. A private link (`/api/auth/demo?key=...`) also opens the sample owner's portal with no password. It works on test servers only, and changing `KEY_SHA256` in that route cancels it.

Free limits: the site sleeps after 15 minutes without visitors and takes a minute or more to wake. The database expires 30 days after it is created, and a workspace can have only one free database. Reminders don't run on their own.

## Turn on Square Sandbox

Square is only for the $25 a month that businesses pay Rivbend, on the website. Customers pay at the shop, so the app takes no customer payments.

1. At https://developer.squareup.com/apps create an app and copy its **Sandbox** values into `.env.local` (or Render).
2. Run `npm run square:setup`. It creates the $25 plan and prints the plan ID to add.
3. In the Square app, add a webhook to `https://YOUR-ADDRESS/api/webhooks/square` for `subscription.*` and `invoice.*`.

What to test afterwards is in [docs/SANDBOX-TESTS.md](docs/SANDBOX-TESTS.md). See also the [security audit](docs/SECURITY-AUDIT.md) and [app store checklist](docs/APP-STORE-CHECKLIST.md).

## Turn on texted sign-in codes

Customers sign in with a phone number and a 6-digit code. While `SMS_ENABLED` is `false`, a test server shows the code on screen and sends nothing. To send real texts, set `SMS_ENABLED=true`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER`. Twilio charges per text and needs US senders to register first. Only sign-in codes are texted.

## Rules for code that touches the database

- Use `withTenant(db, tenantId, ...)` for anything done for one business. PostgreSQL then hides every other business's rows, even if a query forgets its filter.
- Use `withSystem(db, ...)` only for work with no single tenant: sign-in, slug lookup, verified webhooks, reminders, super-admin.
- A new table needs row-level security in its migration. A test fails if it is missing.
- To change the schema, edit `packages/db/src/schema.ts`, then run `npm run db:generate`.

## Additions to the original schema spec

- `staff_services.tenant_id`: lets the database refuse links between two businesses.
- `appointments.blocked_until`: end time plus buffer, used by the constraint that prevents double booking.
