-- Hand-written: things drizzle-kit does not generate.

-- 1. Double-booking backstop. Even if application code has a bug, one staff
--    member cannot hold two overlapping bookings (buffer time included).
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_double_booking
  EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(start_datetime, blocked_until, '[)') WITH &&
  )
  WHERE (status IN ('confirmed', 'completed'));
--> statement-breakpoint

-- 2. Roles. Neither can log in; the app switches to one per transaction
--    (see withTenant and withSystem in src/client.ts).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rivbend_app') THEN
    CREATE ROLE rivbend_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rivbend_system') THEN
    CREATE ROLE rivbend_system NOLOGIN;
  END IF;
END $$;
--> statement-breakpoint
-- INHERIT FALSE matters: otherwise the login user would match rivbend_system's
-- policies without switching roles, and a query outside withTenant would see
-- every business. This syntax needs PostgreSQL 16 or later.
GRANT rivbend_app, rivbend_system TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO rivbend_app, rivbend_system;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  users, tenants, staff_members, staff_schedules, availability_overrides,
  services, staff_services, appointments, webhook_events
  TO rivbend_system;
--> statement-breakpoint

-- rivbend_app gets no access to users (password hashes) or webhook_events.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  staff_members, staff_schedules, availability_overrides,
  services, staff_services, appointments
  TO rivbend_app;
--> statement-breakpoint
-- A business can edit its profile but not its owner, subscription or Square
-- fields. Those change only through withSystem, e.g. a verified webhook.
GRANT SELECT ON tenants TO rivbend_app;
--> statement-breakpoint
GRANT UPDATE (
  business_name, slug, category, logo_url, primary_color, phone, email,
  address, city, state, zip, timezone, booking_lead_time_mins,
  cancellation_window_hours, require_deposit
) ON tenants TO rivbend_app;
--> statement-breakpoint

-- 3. Row-level security. FORCE applies it to the table owner as well, so a
--    query that never picked a role returns no rows.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'tenants', 'staff_members', 'staff_schedules',
    'availability_overrides', 'services', 'staff_services',
    'appointments', 'webhook_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY system_all ON %I TO rivbend_system USING (true) WITH CHECK (true)', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'staff_members', 'staff_schedules', 'availability_overrides',
    'services', 'staff_services', 'appointments'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO rivbend_app
         USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)
         WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenants TO rivbend_app
  USING (id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
