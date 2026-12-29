ALTER TYPE "public"."appointment_status" ADD VALUE 'pending_payment';--> statement-breakpoint
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_money";--> statement-breakpoint
DROP INDEX "appointments_reminder_idx";--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "amount_due_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "refunded_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "hold_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "reminder_2h_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "square_location_id" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "square_token_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "appointments_reminder_idx" ON "appointments" USING btree ("start_datetime") WHERE "appointments"."status" = 'confirmed' AND "appointments"."reminder_2h_sent_at" IS NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_money" CHECK ("appointments"."price_cents" >= 0 AND "appointments"."amount_due_cents" >= 0 AND "appointments"."deposit_paid_cents" >= 0 AND "appointments"."refunded_cents" BETWEEN 0 AND "appointments"."deposit_paid_cents");