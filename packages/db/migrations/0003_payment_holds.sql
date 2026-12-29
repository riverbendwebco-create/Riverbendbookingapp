-- A booking waiting for payment must hold its slot too. Written as "every status
-- except" because PostgreSQL cannot use an enum value added in the same
-- transaction, and all pending migrations run in one.
ALTER TABLE appointments DROP CONSTRAINT appointments_no_double_booking;
--> statement-breakpoint
ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_double_booking
  EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(start_datetime, blocked_until, '[)') WITH &&
  )
  WHERE (status NOT IN ('canceled', 'no_show'));
--> statement-breakpoint
ALTER TABLE appointments
  ADD CONSTRAINT appointments_hold_only_while_pending
  CHECK ((hold_expires_at IS NULL) = (status IN ('confirmed', 'completed', 'canceled', 'no_show')));
