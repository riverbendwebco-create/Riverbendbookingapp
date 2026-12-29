import { canTakePayments, schema, withSystem, withTenant, pgErrorCode, type Database, type Tenant } from "@rivbend/db";
import {
  isBookingOpen,
  onboardingSchema,
  staffOffersSchema,
  trialEndsAt,
  type BusinessInput,
  type ScheduleInput,
  type ServiceInput,
  type StaffInput,
} from "@rivbend/shared";
import { and, asc, desc, eq, gt, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Membership, User } from "./accounts";
import { config } from "./config";
import { AppError } from "./errors";

const { appointments, availabilityOverrides, services, staffMembers, staffSchedules, staffServices, tenants, users } = schema;

const slugTaken = (error: unknown): never => {
  const constraint = (error as { cause?: { constraint?: string } }).cause?.constraint;
  if (pgErrorCode(error) === "23505" && constraint === "tenants_slug_unique") {
    throw new AppError(409, "That booking link is already taken. Please choose another.", "slug_taken");
  }
  throw error;
};

/** Creates the business, services, team and hours together, or nothing at all. */
export async function createBusiness(db: Database, user: User, input: z.output<typeof onboardingSchema>): Promise<string> {
  return withSystem(db, async (tx) => {
    // Locks the person's row, so a double-click cannot create two businesses.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");
    const [existing] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.ownerUserId, user.id)).limit(1);
    if (existing) throw new AppError(409, "You already have a business on Rivbend.", "has_business");
    const [tenant] = await tx
      .insert(tenants)
      // A deposit rule needs Square, which is connected later.
      .values({ ...input.business, email: input.business.email ?? user.email, requireDeposit: false, ownerUserId: user.id })
      .returning({ id: tenants.id });
    const tenantId = tenant!.id;
    if (user.role === "customer" || user.role === "staff") await tx.update(users).set({ role: "owner" }).where(eq(users.id, user.id));
    const newServices = await tx.insert(services).values(input.services.map((s, i) => ({ ...s, tenantId, sortOrder: i }))).returning({ id: services.id });
    const newStaff = await tx
      .insert(staffMembers)
      .values(input.staff.map((p, i) => ({ ...p, tenantId, sortOrder: i, userId: i === 0 ? user.id : null })))
      .returning({ id: staffMembers.id });
    await tx.insert(staffSchedules).values(newStaff.flatMap((p) => input.hours.map((h) => ({ ...h, tenantId, staffId: p.id }))));
    await tx.insert(staffServices).values(newStaff.flatMap((p) => newServices.map((s) => ({ tenantId, staffId: p.id, serviceId: s.id }))));
    return tenantId;
  }).catch(slugTaken);
}

/** Business details that are safe to show anyone. */
const publicProfile = (t: Tenant) => ({
  businessName: t.businessName,
  slug: t.slug,
  category: t.category,
  logoUrl: t.logoUrl,
  primaryColor: t.primaryColor,
  phone: t.phone,
  address: t.address,
  city: t.city,
  state: t.state,
  zip: t.zip,
  timezone: t.timezone,
  cancellationWindowHours: t.cancellationWindowHours,
});

export const tenantIdBySlug = async (db: Database, slug: string): Promise<string> => {
  const [row] = await withSystem(db, (tx) => tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug.toLowerCase())));
  if (!row) throw new AppError(404, "We couldn't find that business.", "not_found");
  return row.id;
};

export async function publicBusiness(db: Database, slug: string, trialDays: number, now: Date) {
  const tenantId = await tenantIdBySlug(db, slug);
  return withTenant(db, tenantId, async (tx) => {
    const [tenant] = await tx.select().from(tenants);
    const serviceRows = await tx.select().from(services).where(eq(services.isActive, true)).orderBy(asc(services.sortOrder), asc(services.name));
    const staffRows = await tx.select().from(staffMembers).where(eq(staffMembers.isActive, true)).orderBy(asc(staffMembers.sortOrder), asc(staffMembers.displayName));
    const offers = await tx.select().from(staffServices);
    const payments = canTakePayments(tenant!) && config.square.configured;
    return {
      ...publicProfile(tenant!),
      bookingOpen: isBookingOpen(tenant!, trialDays, now),
      takesPayments: payments,
      depositRequired: payments && tenant!.requireDeposit,
      services: serviceRows
        .map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          priceCents: s.priceCents,
          depositCents: s.depositCents,
          durationMins: s.durationMins,
          staff: staffRows.flatMap((p) => {
            const offer = offers.find((o) => o.staffId === p.id && o.serviceId === s.id);
            return offer ? [{ id: p.id, priceCents: offer.customPriceCents ?? s.priceCents, durationMins: offer.customDurationMins ?? s.durationMins }] : [];
          }),
        }))
        .filter((s) => s.staff.length > 0),
      staff: staffRows.map((p) => ({ id: p.id, displayName: p.displayName, title: p.title, bio: p.bio, avatarUrl: p.avatarUrl })),
    };
  });
}
export type PublicBusiness = Awaited<ReturnType<typeof publicBusiness>>;

export async function searchBusinesses(db: Database, q: string, trialDays: number, now: Date) {
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await withSystem(db, (tx) =>
    tx
      .select()
      .from(tenants)
      .where(
        and(
          inArray(tenants.subscriptionStatus, ["trialing", "active"]),
          q ? or(ilike(tenants.businessName, pattern), ilike(tenants.city, pattern), ilike(tenants.category, pattern)) : undefined,
        ),
      )
      .orderBy(asc(tenants.businessName))
      .limit(60),
  );
  return rows.filter((t) => isBookingOpen(t, trialDays, now)).slice(0, 30).map(publicProfile);
}

export async function dashboard(db: Database, tenantId: string, trialDays: number, now: Date) {
  return withTenant(db, tenantId, async (tx) => {
    const [t] = await tx.select().from(tenants);
    const serviceRows = await tx.select().from(services).orderBy(asc(services.sortOrder), asc(services.name));
    const staffRows = await tx.select().from(staffMembers).orderBy(asc(staffMembers.sortOrder), asc(staffMembers.displayName));
    const shifts = await tx.select().from(staffSchedules).orderBy(asc(staffSchedules.dayOfWeek), asc(staffSchedules.startTime));
    const offers = await tx.select().from(staffServices);
    const timeOff = await tx.select().from(availabilityOverrides).where(gt(availabilityOverrides.endDatetime, now)).orderBy(asc(availabilityOverrides.startDatetime));
    return {
      business: {
        ...publicProfile(t!),
        email: t!.email,
        bookingLeadTimeMins: t!.bookingLeadTimeMins,
        requireDeposit: t!.requireDeposit,
        squareConnected: canTakePayments(t!),
        bookingOpen: isBookingOpen(t!, trialDays, now),
      },
      services: serviceRows.map(({ tenantId: _t, ...s }) => s),
      staff: staffRows.map(({ tenantId: _t, userId, ...p }) => ({
        ...p,
        hasLogin: userId !== null,
        shifts: shifts.filter((s) => s.staffId === p.id).map(({ dayOfWeek, startTime, endTime, isWorking }) => ({ dayOfWeek, startTime, endTime, isWorking })),
        offers: offers.filter((o) => o.staffId === p.id).map(({ serviceId, customPriceCents, customDurationMins }) => ({ serviceId, customPriceCents, customDurationMins })),
      })),
      timeOff: timeOff.map((o) => ({ id: o.id, staffId: o.staffId, start: o.startDatetime, end: o.endDatetime, reason: o.reason })),
    };
  });
}
export type Dashboard = Awaited<ReturnType<typeof dashboard>>;

/** Billing details for the web only. Never sent to the mobile app. */
export function billingSummary(t: Tenant, trialDays: number) {
  return { status: t.subscriptionStatus, hasSubscription: t.squareSubscriptionId !== null, trialEndsAt: trialEndsAt(t.createdAt, trialDays) };
}

export async function updateBusiness(db: Database, tenantId: string, patch: Partial<BusinessInput>): Promise<void> {
  if (Object.keys(patch).length === 0) return;
  await withTenant(db, tenantId, async (tx) => {
    if (patch.requireDeposit) {
      const [t] = await tx.select().from(tenants);
      if (!canTakePayments(t!)) throw new AppError(409, "Connect Square first to require deposits.", "square_needed");
    }
    await tx.update(tenants).set(patch).where(eq(tenants.id, tenantId));
  }).catch(slugTaken);
}

const missing = (what: string): never => {
  throw new AppError(404, `${what} not found.`, "not_found");
};

export async function saveService(db: Database, tenantId: string, id: string | null, input: ServiceInput): Promise<string> {
  return withTenant(db, tenantId, async (tx) => {
    if (id) {
      const [row] = await tx.update(services).set(input).where(eq(services.id, id)).returning({ id: services.id });
      return row?.id ?? missing("Service");
    }
    const [row] = await tx.insert(services).values({ ...input, tenantId }).returning({ id: services.id });
    // Everyone offers a new service until the owner says otherwise.
    const people = await tx.select({ id: staffMembers.id }).from(staffMembers);
    if (people.length > 0) await tx.insert(staffServices).values(people.map((p) => ({ tenantId, staffId: p.id, serviceId: row!.id })));
    return row!.id;
  });
}

export async function createStaff(db: Database, tenantId: string, input: StaffInput): Promise<string> {
  return withTenant(db, tenantId, async (tx) => {
    const [first] = await tx.select().from(staffMembers).orderBy(asc(staffMembers.sortOrder)).limit(1);
    const [row] = await tx.insert(staffMembers).values({ ...input, tenantId }).returning({ id: staffMembers.id });
    const staffId = row!.id;
    // Start from the first person's hours and all active services.
    const shifts = first ? await tx.select().from(staffSchedules).where(eq(staffSchedules.staffId, first.id)) : [];
    if (shifts.length > 0) await tx.insert(staffSchedules).values(shifts.map(({ id: _id, ...s }) => ({ ...s, staffId })));
    const all = await tx.select({ id: services.id }).from(services).where(eq(services.isActive, true));
    if (all.length > 0) await tx.insert(staffServices).values(all.map((s) => ({ tenantId, staffId, serviceId: s.id })));
    return staffId;
  });
}

export interface StaffChanges {
  profile?: Partial<StaffInput>;
  shifts?: ScheduleInput[];
  offers?: z.output<typeof staffOffersSchema>;
}

export async function updateStaff(db: Database, tenantId: string, staffId: string, changes: StaffChanges): Promise<void> {
  await withTenant(db, tenantId, async (tx) => {
    // The same lock bookings take, so hours never change halfway through one.
    const [person] = await tx.select().from(staffMembers).where(eq(staffMembers.id, staffId)).for("update");
    if (!person) missing("Team member");
    if (changes.profile && Object.keys(changes.profile).length > 0) {
      await tx.update(staffMembers).set(changes.profile).where(eq(staffMembers.id, staffId));
    }
    if (changes.shifts) {
      await tx.delete(staffSchedules).where(eq(staffSchedules.staffId, staffId));
      if (changes.shifts.length > 0) await tx.insert(staffSchedules).values(changes.shifts.map((s) => ({ ...s, tenantId, staffId })));
    }
    if (changes.offers) {
      await tx.delete(staffServices).where(eq(staffServices.staffId, staffId));
      if (changes.offers.length > 0) await tx.insert(staffServices).values(changes.offers.map((o) => ({ ...o, tenantId, staffId })));
    }
  }).catch((error) => {
    if (pgErrorCode(error) === "23503") throw new AppError(422, "One of those services doesn't exist.");
    throw error;
  });
}

export async function addTimeOff(db: Database, tenantId: string, input: { staffId: string | null; start: Date; end: Date; reason: string | null }) {
  return withTenant(db, tenantId, async (tx) => {
    const [row] = await tx
      .insert(availabilityOverrides)
      .values({ tenantId, staffId: input.staffId, startDatetime: input.start, endDatetime: input.end, reason: input.reason })
      .returning({ id: availabilityOverrides.id });
    const [clash] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.status, "confirmed"),
          lt(appointments.startDatetime, input.end),
          gt(appointments.endDatetime, input.start),
          input.staffId ? eq(appointments.staffId, input.staffId) : undefined,
        ),
      );
    return { id: row!.id, existingBookings: clash!.n };
  }).catch((error) => {
    if (pgErrorCode(error) === "23503") throw new AppError(422, "That team member doesn't exist.");
    throw error;
  });
}

export async function removeTimeOff(db: Database, tenantId: string, id: string): Promise<void> {
  const rows = await withTenant(db, tenantId, (tx) =>
    tx.delete(availabilityOverrides).where(eq(availabilityOverrides.id, id)).returning({ id: availabilityOverrides.id }),
  );
  if (rows.length === 0) missing("Time off");
}

/** Staff see only their own bookings. Owners see everyone's. */
export async function listAppointments(db: Database, member: Pick<Membership, "tenantId" | "role" | "staffId">, from: Date, to: Date) {
  return withTenant(db, member.tenantId, async (tx) => {
    const rows = await tx
      .select({ a: appointments, staff: staffMembers.displayName, service: services.name })
      .from(appointments)
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffId))
      .innerJoin(services, eq(services.id, appointments.serviceId))
      .where(
        and(
          gte(appointments.startDatetime, from),
          lt(appointments.startDatetime, to),
          member.role === "staff" ? eq(appointments.staffId, member.staffId!) : undefined,
        ),
      )
      .orderBy(asc(appointments.startDatetime))
      .limit(1000);
    return rows.map(({ a, staff, service }) => ({
      id: a.id,
      staffId: a.staffId,
      staffName: staff,
      serviceName: service,
      customerName: a.customerName,
      customerEmail: a.customerEmail,
      customerPhone: a.customerPhone,
      start: a.startDatetime,
      end: a.endDatetime,
      priceCents: a.priceCents,
      paidCents: a.depositPaidCents,
      refundedCents: a.refundedCents,
      status: a.status,
      notes: a.notes,
    }));
  });
}
export type OwnerAppointment = Awaited<ReturnType<typeof listAppointments>>[number];

export async function customerBookings(db: Database, userId: string) {
  return withSystem(db, (tx) =>
    tx
      .select({ a: appointments, t: tenants, staff: staffMembers.displayName, service: services.name })
      .from(appointments)
      .innerJoin(tenants, eq(tenants.id, appointments.tenantId))
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffId))
      .innerJoin(services, eq(services.id, appointments.serviceId))
      .where(and(eq(appointments.customerUserId, userId), inArray(appointments.status, ["confirmed", "completed", "no_show", "canceled"])))
      .orderBy(desc(appointments.startDatetime))
      .limit(100),
  );
}

/** Every business, for the super-admin. */
export async function adminOverview(db: Database, search: string, now: Date) {
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  return withSystem(db, async (tx) => {
    const counts = await tx.select({ status: tenants.subscriptionStatus, n: sql<number>`count(*)::int` }).from(tenants).groupBy(tenants.subscriptionStatus);
    const rows = await tx
      .select({
        id: tenants.id,
        businessName: tenants.businessName,
        slug: tenants.slug,
        status: tenants.subscriptionStatus,
        createdAt: tenants.createdAt,
        ownerName: users.fullName,
        ownerEmail: users.email,
        squareConnected: sql<boolean>`${tenants.squareAccessTokenEncrypted} IS NOT NULL`,
        bookings30d: sql<number>`(SELECT count(*)::int FROM ${appointments} a WHERE a.tenant_id = ${tenants.id} AND a.created_at > ${new Date(now.getTime() - 30 * 86_400_000).toISOString()}::timestamptz)`,
      })
      .from(tenants)
      .innerJoin(users, eq(users.id, tenants.ownerUserId))
      .where(search ? or(ilike(tenants.businessName, pattern), ilike(tenants.slug, pattern), ilike(users.email, pattern)) : undefined)
      .orderBy(desc(tenants.createdAt))
      .limit(200);
    const count = (status: string) => counts.find((c) => c.status === status)?.n ?? 0;
    return {
      active: count("active"),
      trialing: count("trialing"),
      pastDue: count("past_due"),
      canceled: count("canceled"),
      mrrCents: count("active") * 2500,
      businesses: rows,
    };
  });
}
