/**
 * Table definitions. Row-level security, database roles and the double-booking
 * constraint live in migrations/0001_tenant_isolation.sql.
 *
 * Tables owned by a business carry tenant_id, and links between them use
 * composite foreign keys (tenant_id, id), so PostgreSQL itself refuses a row
 * that points at another business's staff or services.
 */
import {
  APPOINTMENT_STATUSES,
  SUBSCRIPTION_STATUSES,
  USER_ROLES,
} from "@rivbend/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const utc = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => utc("created_at").notNull().defaultNow();
const tenantId = () =>
  uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" });

export const userRole = pgEnum("user_role", USER_ROLES);
export const subscriptionStatus = pgEnum("subscription_status", SUBSCRIPTION_STATUSES);
export const appointmentStatus = pgEnum("appointment_status", APPOINTMENT_STATUSES);

export const users = pgTable(
  "users",
  {
    id: id(),
    /** Null for customers, who sign in with a texted code. Owners and staff always have one. */
    email: text("email"),
    phone: text("phone"),
    /** A number like +15635550142 this person proved is theirs. Only customers sign in this way. */
    phoneLogin: text("phone_login").unique(),
    passwordHash: text("password_hash"),
    appleSub: text("apple_sub").unique(),
    fullName: text("full_name").notNull(),
    role: userRole("role").notNull().default("customer"),
    pushToken: text("push_token"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_lower_key").on(sql`lower(${t.email})`)],
);

/** The latest sign-in code texted to each number. Only a keyed hash of the code is kept. */
export const phoneCodes = pgTable("phone_codes", {
  phone: text("phone").primaryKey(),
  codeHash: text("code_hash").notNull(),
  tries: integer("tries").notNull().default(0),
  expiresAt: utc("expires_at").notNull(),
});

export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    businessName: text("business_name").notNull(),
    slug: text("slug").notNull().unique(),
    category: text("category").notNull(),
    logoUrl: text("logo_url"),
    primaryColor: text("primary_color").notNull().default("#1F4E5F"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),
    timezone: text("timezone").notNull().default("America/Chicago"),
    bookingLeadTimeMins: integer("booking_lead_time_mins").notNull().default(60),
    cancellationWindowHours: integer("cancellation_window_hours").notNull().default(24),
    subscriptionStatus: subscriptionStatus("subscription_status").notNull().default("trialing"),
    squareSubscriptionId: text("square_subscription_id").unique(),
    squareCustomerId: text("square_customer_id"),
    squareMerchantId: text("square_merchant_id"),
    squareAccessTokenEncrypted: text("square_access_token_encrypted"),
    squareRefreshTokenEncrypted: text("square_refresh_token_encrypted"),
    /** Unused, like the other deposit and payment columns: customers pay at the shop. */
    squareLocationId: text("square_location_id"),
    squareTokenExpiresAt: utc("square_token_expires_at"),
    requireDeposit: boolean("require_deposit").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("tenants_owner_user_id_idx").on(t.ownerUserId),
    index("tenants_square_customer_id_idx").on(t.squareCustomerId),
    index("tenants_square_merchant_id_idx").on(t.squareMerchantId),
    check("tenants_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check("tenants_primary_color_format", sql`${t.primaryColor} ~ '^#[0-9A-Fa-f]{6}$'`),
    check(
      "tenants_policy_nonnegative",
      sql`${t.bookingLeadTimeMins} >= 0 AND ${t.cancellationWindowHours} >= 0`,
    ),
  ],
);

export const staffMembers = pgTable(
  "staff_members",
  {
    id: id(),
    tenantId: tenantId(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    displayName: text("display_name").notNull(),
    title: text("title"),
    bio: text("bio"),
    avatarUrl: text("avatar_url"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("staff_members_tenant_id_id_key").on(t.tenantId, t.id),
    unique("staff_members_tenant_id_user_id_key").on(t.tenantId, t.userId),
    index("staff_members_user_id_idx").on(t.userId),
  ],
);

export const staffSchedules = pgTable(
  "staff_schedules",
  {
    id: id(),
    tenantId: tenantId(),
    staffId: uuid("staff_id").notNull(),
    /** 0 = Sunday … 6 = Saturday, in the business's time zone. */
    dayOfWeek: smallint("day_of_week").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    isWorking: boolean("is_working").notNull().default(true),
  },
  (t) => [
    foreignKey({
      name: "staff_schedules_staff_fk",
      columns: [t.tenantId, t.staffId],
      foreignColumns: [staffMembers.tenantId, staffMembers.id],
    }).onDelete("cascade"),
    // Several rows per day are allowed, for split shifts such as a lunch break.
    unique("staff_schedules_shift_key").on(t.tenantId, t.staffId, t.dayOfWeek, t.startTime),
    check("staff_schedules_day_range", sql`${t.dayOfWeek} BETWEEN 0 AND 6`),
    check(
      "staff_schedules_time_format",
      sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND ${t.endTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check("staff_schedules_time_order", sql`${t.startTime} < ${t.endTime}`),
  ],
);

export const availabilityOverrides = pgTable(
  "availability_overrides",
  {
    id: id(),
    tenantId: tenantId(),
    /** Null means the whole business is closed. */
    staffId: uuid("staff_id"),
    startDatetime: utc("start_datetime").notNull(),
    endDatetime: utc("end_datetime").notNull(),
    reason: text("reason"),
  },
  (t) => [
    foreignKey({
      name: "availability_overrides_staff_fk",
      columns: [t.tenantId, t.staffId],
      foreignColumns: [staffMembers.tenantId, staffMembers.id],
    }).onDelete("cascade"),
    index("availability_overrides_lookup_idx").on(t.tenantId, t.startDatetime),
    check("availability_overrides_order", sql`${t.startDatetime} < ${t.endDatetime}`),
  ],
);

export const services = pgTable(
  "services",
  {
    id: id(),
    tenantId: tenantId(),
    name: text("name").notNull(),
    description: text("description"),
    priceCents: integer("price_cents").notNull(),
    depositCents: integer("deposit_cents"),
    durationMins: integer("duration_mins").notNull(),
    bufferAfterMins: integer("buffer_after_mins").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("services_tenant_id_id_key").on(t.tenantId, t.id),
    check("services_price", sql`${t.priceCents} >= 0`),
    check("services_deposit", sql`${t.depositCents} IS NULL OR ${t.depositCents} BETWEEN 0 AND ${t.priceCents}`),
    check("services_duration", sql`${t.durationMins} > 0 AND ${t.bufferAfterMins} >= 0`),
  ],
);

export const staffServices = pgTable(
  "staff_services",
  {
    tenantId: tenantId(),
    staffId: uuid("staff_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    customPriceCents: integer("custom_price_cents"),
    customDurationMins: integer("custom_duration_mins"),
  },
  (t) => [
    primaryKey({ columns: [t.staffId, t.serviceId] }),
    foreignKey({
      name: "staff_services_staff_fk",
      columns: [t.tenantId, t.staffId],
      foreignColumns: [staffMembers.tenantId, staffMembers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "staff_services_service_fk",
      columns: [t.tenantId, t.serviceId],
      foreignColumns: [services.tenantId, services.id],
    }).onDelete("cascade"),
    index("staff_services_service_idx").on(t.tenantId, t.serviceId),
    check("staff_services_price", sql`${t.customPriceCents} IS NULL OR ${t.customPriceCents} >= 0`),
    check("staff_services_duration", sql`${t.customDurationMins} IS NULL OR ${t.customDurationMins} > 0`),
  ],
);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    tenantId: tenantId(),
    staffId: uuid("staff_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    /** Null for guest web bookings, and after a customer deletes their account. */
    customerUserId: uuid("customer_user_id").references(() => users.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email"),
    customerPhone: text("customer_phone"),
    startDatetime: utc("start_datetime").notNull(),
    endDatetime: utc("end_datetime").notNull(),
    /** End time plus the service's buffer when booked. The staff member is busy until then. */
    blockedUntil: utc("blocked_until").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** What the customer agreed to pay online. Zero means pay at the shop. */
    amountDueCents: integer("amount_due_cents").notNull().default(0),
    /** What was paid online, whether a deposit or the full price. */
    depositPaidCents: integer("deposit_paid_cents").notNull().default(0),
    refundedCents: integer("refunded_cents").notNull().default(0),
    squarePaymentId: text("square_payment_id").unique(),
    status: appointmentStatus("status").notNull().default("confirmed"),
    notes: text("notes"),
    /** Set only while status is pending_payment. After this the slot can be taken. */
    holdExpiresAt: utc("hold_expires_at"),
    /** The 24-hour reminder. */
    reminderSentAt: utc("reminder_sent_at"),
    reminder2hSentAt: utc("reminder_2h_sent_at"),
    createdAt: createdAt(),
  },
  (t) => [
    // Staff and services with bookings are deactivated, not deleted.
    foreignKey({
      name: "appointments_staff_fk",
      columns: [t.tenantId, t.staffId],
      foreignColumns: [staffMembers.tenantId, staffMembers.id],
    }),
    foreignKey({
      name: "appointments_service_fk",
      columns: [t.tenantId, t.serviceId],
      foreignColumns: [services.tenantId, services.id],
    }),
    index("appointments_tenant_start_idx").on(t.tenantId, t.startDatetime),
    index("appointments_customer_idx").on(t.customerUserId),
    index("appointments_reminder_idx")
      .on(t.startDatetime)
      .where(sql`${t.status} = 'confirmed' AND ${t.reminder2hSentAt} IS NULL`),
    check(
      "appointments_time_order",
      sql`${t.startDatetime} < ${t.endDatetime} AND ${t.endDatetime} <= ${t.blockedUntil}`,
    ),
    check("appointments_money", sql`${t.priceCents} >= 0 AND ${t.amountDueCents} >= 0 AND ${t.depositPaidCents} >= 0 AND ${t.refundedCents} BETWEEN 0 AND ${t.depositPaidCents}`),
  ],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    /** Null until the event has been handled. */
    processedAt: utc("processed_at"),
  },
  (t) => [check("webhook_events_provider", sql`${t.provider} IN ('square')`)],
);
