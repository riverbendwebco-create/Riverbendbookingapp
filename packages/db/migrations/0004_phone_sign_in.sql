CREATE TABLE "phone_codes" (
	"phone" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_login" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_login_unique" UNIQUE("phone_login");--> statement-breakpoint
-- A phone account is only ever a customer: owners and staff sign in with an email and password.
ALTER TABLE "users" ADD CONSTRAINT "users_phone_or_email" CHECK (("email" IS NULL) = ("phone_login" IS NOT NULL) AND ("phone_login" IS NULL OR "role" = 'customer'));--> statement-breakpoint
ALTER TABLE phone_codes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE phone_codes FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY system_all ON phone_codes TO rivbend_system USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON phone_codes TO rivbend_system;
