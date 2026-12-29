import {
  addDays,
  BOOKING_HORIZON_DAYS,
  getSlots,
  isBookingOpen,
  localToUtc,
  utcToLocal,
  type AppointmentStatus,
  type BookingInput,
  type LocalDate,
  type Slot,
} from "@rivbend/shared";
import { and, asc, eq, gt, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { withTenant, type Database, type Tx } from "./client";
import {
  appointments,
  availabilityOverrides,
  services,
  staffMembers,
  staffSchedules,
  staffServices,
  tenants,
} from "./schema";

export type Tenant = typeof tenants.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;

export type BookingErrorCode =
  | "slot_taken"
  | "not_bookable"
  | "booking_paused"
  | "not_found"
  | "not_allowed";

/** An expected problem whose message can be shown to the customer. */
export class BookingError extends Error {
  constructor(
    readonly code: BookingErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const SLOT_TAKEN = "That time was just taken. Please choose another.";
const plusMins = (d: Date, mins: number) => new Date(d.getTime() + mins * 60_000);

/** PostgreSQL error code, whether or not Drizzle wrapped the error. */
export function pgErrorCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.code;
}

/** Turns "someone else got there first" database errors into a friendly one. */
async function slotErrors<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (["23P01", "40P01"].includes(pgErrorCode(error) ?? "")) throw new BookingError("slot_taken", SLOT_TAKEN);
    throw error;
  }
}

async function getTenant(tx: Tx): Promise<Tenant> {
  const [tenant] = await tx.select().from(tenants); // Row-level security leaves exactly one.
  if (!tenant) throw new BookingError("not_found", "Business not found.");
  return tenant;
}

/** The people who offer a service, each with their own price and duration. */
async function getProviders(tx: Tx, serviceId: string, staffId: string | null) {
  const rows = await tx
    .select({ staff: staffMembers, service: services, offer: staffServices })
    .from(staffServices)
    .innerJoin(staffMembers, eq(staffMembers.id, staffServices.staffId))
    .innerJoin(services, eq(services.id, staffServices.serviceId))
    .where(
      and(
        eq(staffServices.serviceId, serviceId),
        eq(services.isActive, true),
        eq(staffMembers.isActive, true),
        staffId ? eq(staffMembers.id, staffId) : undefined,
      ),
    )
    .orderBy(asc(staffMembers.sortOrder), asc(staffMembers.displayName));
  return rows.map(({ staff, service, offer }) => ({
    id: staff.id,
    priceCents: offer.customPriceCents ?? service.priceCents,
    durationMins: offer.customDurationMins ?? service.durationMins,
    bufferAfterMins: service.bufferAfterMins,
  }));
}
type Provider = Awaited<ReturnType<typeof getProviders>>[number];

async function slotsFor(tx: Tx, tenant: Tenant, providers: Provider[], dates: LocalDate[], now: Date, includeTaken = false): Promise<Map<LocalDate, Slot[]>> {
  if (providers.length === 0 || dates.length === 0) return new Map(dates.map((d) => [d, []]));
  const ids = providers.map((p) => p.id);
  // A day either side covers every time zone and bookings that run past midnight.
  const from = new Date(`${addDays(dates[0]!, -1)}T00:00:00Z`);
  const to = new Date(`${addDays(dates.at(-1)!, 2)}T00:00:00Z`);

  const shifts = await tx.select().from(staffSchedules).where(inArray(staffSchedules.staffId, ids));
  const timeOff = await tx
    .select()
    .from(availabilityOverrides)
    .where(
      and(
        or(isNull(availabilityOverrides.staffId), inArray(availabilityOverrides.staffId, ids)),
        lt(availabilityOverrides.startDatetime, to),
        gt(availabilityOverrides.endDatetime, from),
      ),
    );
  const busy = await tx
    .select({ staffId: appointments.staffId, start: appointments.startDatetime, end: appointments.blockedUntil })
    .from(appointments)
    .where(
      and(
        inArray(appointments.staffId, ids),
        lt(appointments.startDatetime, to),
        gt(appointments.blockedUntil, from),
        or(
          inArray(appointments.status, ["confirmed", "completed"]),
          and(eq(appointments.status, "pending_payment"), gt(appointments.holdExpiresAt, now)),
        ),
      ),
    );

  const staff = providers.map((p) => ({
    ...p,
    shifts: shifts.filter((s) => s.staffId === p.id),
    busy: busy.filter((b) => b.staffId === p.id),
    timeOff: timeOff
      .filter((t) => t.staffId === null || t.staffId === p.id)
      .map((t) => ({ start: t.startDatetime, end: t.endDatetime })),
  }));
  return new Map(
    dates.map((date) => [
      date,
      getSlots({ timeZone: tenant.timezone, date, now, leadTimeMins: tenant.bookingLeadTimeMins, staff, includeTaken }),
    ]),
  );
}

export interface AvailabilityQuery {
  serviceId: string;
  staffId: string | null;
  from: LocalDate;
  days: number;
  /** Also list taken times, with no staffIds. */
  includeTaken?: boolean;
}

/** Open times per day. Empty lists while the business's online booking is paused. */
export function getAvailability(
  db: Database,
  tenantId: string,
  query: AvailabilityQuery,
  options: { trialDays: number; now?: Date },
): Promise<{ timeZone: string; days: { date: LocalDate; slots: Slot[] }[] }> {
  const now = options.now ?? new Date();
  return withTenant(db, tenantId, async (tx) => {
    const tenant = await getTenant(tx);
    const last = addDays(utcToLocal(now, tenant.timezone).date, BOOKING_HORIZON_DAYS);
    const dates = Array.from({ length: Math.min(query.days, 31) }, (_, i) => addDays(query.from, i));
    const open = isBookingOpen(tenant, options.trialDays, now) ? dates.filter((d) => d <= last) : [];
    const slots = await slotsFor(tx, tenant, await getProviders(tx, query.serviceId, query.staffId), open, now, query.includeTaken);
    return { timeZone: tenant.timezone, days: dates.map((date) => ({ date, slots: slots.get(date) ?? [] })) };
  });
}

export interface CreateBookingOptions {
  trialDays: number;
  customerUserId?: string | null;
  now?: Date;
}

/**
 * Books a slot for a customer, who pays at the shop.
 *
 * Every person who could take the booking is locked first, so requests for the
 * same person queue up and each one sees the booking made before it. The
 * appointments_no_double_booking constraint backs this up.
 */
export function createBooking(
  db: Database,
  tenantId: string,
  input: BookingInput,
  options: CreateBookingOptions,
): Promise<Appointment> {
  const now = options.now ?? new Date();
  return slotErrors(() =>
    withTenant(db, tenantId, async (tx) => {
      const tenant = await getTenant(tx);
      if (!isBookingOpen(tenant, options.trialDays, now)) {
        throw new BookingError("booking_paused", "This business is not taking online bookings right now.");
      }

      const found = await getProviders(tx, input.serviceId, input.staffId);
      if (found.length === 0) throw new BookingError("not_bookable", "That service is no longer available.");
      await lockStaff(tx, found.map((p) => p.id));

      const repeat = await findRepeat(tx, input);
      if (repeat) return repeat;

      const { date } = utcToLocal(input.start, tenant.timezone);
      if (date > addDays(utcToLocal(now, tenant.timezone).date, BOOKING_HORIZON_DAYS)) {
        throw new BookingError("not_bookable", `Bookings open ${BOOKING_HORIZON_DAYS} days ahead.`);
      }
      const slots = (await slotsFor(tx, tenant, found, [date], now)).get(date) ?? [];
      const slot = slots.find((s) => s.start.getTime() === input.start.getTime());
      if (!slot) throw new BookingError("slot_taken", SLOT_TAKEN);

      const chosenId = await leastBusy(tx, slot.staffIds, tenant.timezone, date);
      const provider = found.find((p) => p.id === chosenId)!;

      const end = plusMins(input.start, provider.durationMins);
      const blockedUntil = plusMins(end, provider.bufferAfterMins);
      return insertBooking(tx, {
        id: input.bookingId,
        tenantId,
        staffId: provider.id,
        serviceId: input.serviceId,
        customerUserId: options.customerUserId ?? null,
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        notes: input.notes,
        startDatetime: input.start,
        endDatetime: end,
        blockedUntil,
        priceCents: provider.priceCents,
      });
    }),
  );
}

/** Adds a booking by hand. Ignores hours and lead time, but never double-books. */
export function createOwnerBooking(
  db: Database,
  tenantId: string,
  input: Omit<BookingInput, "customerEmail" | "customerPhone" | "staffId"> & {
    staffId: string;
    customerEmail?: string | null;
    customerPhone?: string | null;
  },
): Promise<Appointment> {
  return slotErrors(() =>
    withTenant(db, tenantId, async (tx) => {
      const [provider] = await getProviders(tx, input.serviceId, input.staffId);
      if (!provider) throw new BookingError("not_bookable", "That person does not offer that service.");
      await lockStaff(tx, [provider.id]);
      const repeat = await findRepeat(tx, input);
      if (repeat) return repeat;
      const end = plusMins(input.start, provider.durationMins);
      return insertBooking(tx, {
        id: input.bookingId,
        tenantId,
        staffId: provider.id,
        serviceId: input.serviceId,
        customerName: input.customerName,
        customerEmail: input.customerEmail ?? null,
        customerPhone: input.customerPhone ?? null,
        notes: input.notes,
        startDatetime: input.start,
        endDatetime: end,
        blockedUntil: plusMins(end, provider.bufferAfterMins),
        priceCents: provider.priceCents,
      });
    }),
  );
}

async function lockStaff(tx: Tx, ids: string[]): Promise<void> {
  // Same order every time, so two requests cannot each wait on the other.
  await tx
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(inArray(staffMembers.id, ids))
    .orderBy(asc(staffMembers.id))
    .for("update");
}

/** The booking already made by this same request, if the client sent it twice. */
async function findRepeat(
  tx: Tx,
  input: { bookingId: string; serviceId: string; start: Date; customerName: string },
): Promise<Appointment | null> {
  const [row] = await tx.select().from(appointments).where(eq(appointments.id, input.bookingId));
  if (!row) return null;
  const same =
    row.serviceId === input.serviceId &&
    row.startDatetime.getTime() === input.start.getTime() &&
    row.customerName === input.customerName &&
    row.status === "confirmed";
  if (!same) throw new BookingError("slot_taken", SLOT_TAKEN);
  return row;
}

async function insertBooking(tx: Tx, values: typeof appointments.$inferInsert): Promise<Appointment> {
  const [row] = await tx.insert(appointments).values(values).onConflictDoNothing({ target: appointments.id }).returning();
  // Only possible if the id belongs to another business, which we cannot see.
  if (!row) throw new BookingError("slot_taken", SLOT_TAKEN);
  return row;
}

/** Of the people free at that time, whoever has the fewest bookings that day. */
async function leastBusy(tx: Tx, staffIds: string[], timeZone: string, date: LocalDate): Promise<string> {
  if (staffIds.length === 1) return staffIds[0]!;
  const from = localToUtc(date, "00:00", timeZone) ?? new Date(`${date}T00:00:00Z`);
  const rows = await tx
    .select({ staffId: appointments.staffId })
    .from(appointments)
    .where(
      and(
        inArray(appointments.staffId, staffIds),
        inArray(appointments.status, ["confirmed", "completed"]),
        gte(appointments.startDatetime, from),
        lt(appointments.startDatetime, plusMins(from, 24 * 60)),
      ),
    );
  const count = (id: string) => rows.filter((r) => r.staffId === id).length;
  return staffIds.reduce((best, id) => (count(id) < count(best) ? id : best));
}

const ALLOWED: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = {
  confirmed: ["completed", "no_show", "canceled"],
  completed: ["no_show"],
  no_show: ["completed"],
};

/** Changes a booking's status. */
export function setBookingStatus(
  db: Database,
  tenantId: string,
  appointmentId: string,
  status: AppointmentStatus,
  check?: (row: Appointment, tenant: Tenant) => void,
): Promise<{ appointment: Appointment; changed: boolean }> {
  return slotErrors(() =>
    withTenant(db, tenantId, async (tx) => {
      const tenant = await getTenant(tx);
      const [row] = await tx.select().from(appointments).where(eq(appointments.id, appointmentId)).for("update");
      if (!row) throw new BookingError("not_found", "Booking not found.");
      if (row.status === status) return { appointment: row, changed: false };
      check?.(row, tenant);
      if (!ALLOWED[row.status]?.includes(status)) {
        throw new BookingError("not_allowed", `A ${row.status.replace("_", " ")} booking can't be changed to ${status.replace("_", " ")}.`);
      }
      const [updated] = await tx
        .update(appointments)
        .set({ status, holdExpiresAt: null })
        .where(eq(appointments.id, appointmentId))
        .returning();
      return { appointment: updated!, changed: true };
    }),
  );
}

/** Customers can cancel until the business's cancellation window starts. */
export function assertCustomerCanCancel(row: Appointment, tenant: Tenant, now = new Date()): void {
  if (now.getTime() > row.startDatetime.getTime() - tenant.cancellationWindowHours * 3_600_000) {
    throw new BookingError(
      "not_allowed",
      row.startDatetime < now
        ? "This booking has already started."
        : `Online cancellation closes ${tenant.cancellationWindowHours} hours before the booking. Please call the business.`,
    );
  }
}
