import {
  assertCustomerCanCancel,
  createBooking,
  createOwnerBooking,
  schema,
  setBookingStatus,
  withSystem,
  type Appointment,
} from "@rivbend/db";
import type { BookingInput } from "@rivbend/shared";
import { and, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { loadTenant } from "./billing";
import { config } from "./config";
import type { BookingDetails } from "./notify";
import { loadAppointment, refundBooking } from "./payments";
import type { Services } from "./services";
import { sign } from "./signed";

const { appointments, services, staffMembers, tenants, users } = schema;

/** Lets a guest see, cancel or pay for one booking without an account. */
export interface BookingClaims {
  tenantId: string;
  appointmentId: string;
}

export async function manageUrl(row: Appointment): Promise<string> {
  const expires = new Date(row.endDatetime.getTime() + 30 * 86_400_000);
  return `${config.baseUrl}/booking/${await sign("manage", { tenantId: row.tenantId, appointmentId: row.id }, expires)}`;
}

export async function payUrl(row: Appointment): Promise<string> {
  // Outlives the hold a little, so a late visitor sees why instead of a broken link.
  return `${config.baseUrl}/pay/${await sign("pay", { tenantId: row.tenantId, appointmentId: row.id }, "2h")}`;
}

export async function bookingDetails(s: Services, row: Appointment): Promise<BookingDetails> {
  const [found] = await withSystem(s.db, (tx) =>
    tx
      .select({ tenant: tenants, staff: staffMembers, service: services })
      .from(tenants)
      .innerJoin(staffMembers, and(eq(staffMembers.tenantId, tenants.id), eq(staffMembers.id, row.staffId)))
      .innerJoin(services, and(eq(services.tenantId, tenants.id), eq(services.id, row.serviceId)))
      .where(eq(tenants.id, row.tenantId)),
  );
  return { appointment: row, ...found!, manageUrl: await manageUrl(row) };
}

/** Phones to alert for a booking: the owner's, plus the staff member's if they have a login. */
async function teamTokens(s: Services, details: BookingDetails): Promise<string[]> {
  const ids = [details.tenant.ownerUserId, details.staff.userId].filter((id): id is string => id !== null);
  const rows = await withSystem(s.db, (tx) => tx.select({ token: users.pushToken }).from(users).where(inArray(users.id, ids)));
  return [...new Set(rows.flatMap((r) => r.token ?? []))];
}

async function customerTokens(s: Services, row: Appointment): Promise<string[]> {
  if (!row.customerUserId) return [];
  const rows = await withSystem(s.db, (tx) => tx.select({ token: users.pushToken }).from(users).where(eq(users.id, row.customerUserId!)));
  return rows.flatMap((r) => r.token ?? []);
}

export async function notifyConfirmed(s: Services, row: Appointment, options: { alertTeam?: boolean } = {}): Promise<void> {
  const details = await bookingDetails(s, row);
  await s.notify.confirmed(details, options.alertTeam === false ? null : await teamTokens(s, details), await customerTokens(s, row));
}

/** `later` runs after the reply is sent, so slow email never delays a booking. */
type Later = (task: () => Promise<void>) => void;

export async function book(
  s: Services,
  tenantId: string,
  input: BookingInput,
  customerUserId: string | null,
  later: Later,
): Promise<{ status: "confirmed"; manageUrl: string } | { status: "payment_required"; payUrl: string }> {
  const row = await createBooking(s.db, tenantId, input, { trialDays: s.trialDays, customerUserId, now: s.now() });
  if (row.status === "pending_payment") return { status: "payment_required", payUrl: await payUrl(row) };
  later(() => notifyConfirmed(s, row));
  return { status: "confirmed", manageUrl: await manageUrl(row) };
}

export async function bookByOwner(s: Services, tenantId: string, input: Parameters<typeof createOwnerBooking>[2], later: Later) {
  const row = await createOwnerBooking(s.db, tenantId, input, s.now());
  if (row.customerEmail) later(() => notifyConfirmed(s, row, { alertTeam: false }));
  return row;
}

/**
 * Cancels, refunding first: if Square is down the booking stays as it was and
 * trying again is safe, because Square treats the repeat as the same refund.
 */
export async function cancelBooking(
  s: Services,
  tenantId: string,
  appointmentId: string,
  by: "customer" | "business",
  options: { refund: boolean },
  later: Later,
): Promise<{ refundedCents: number }> {
  const row = await loadAppointment(s, tenantId, appointmentId);
  if (row.status === "canceled") return { refundedCents: 0 };
  const check = by === "customer" ? (r: Appointment, t: typeof tenants.$inferSelect) => assertCustomerCanCancel(r, t, s.now()) : undefined;
  check?.(row, await loadTenant(s, tenantId));

  const refundable = options.refund && ["confirmed", "pending_payment"].includes(row.status);
  const refundedCents = refundable ? await refundBooking(s, row, by === "customer" ? "Canceled by customer" : "Canceled by business") : 0;
  const { appointment, changed } = await setBookingStatus(s.db, tenantId, appointmentId, "canceled", check);
  if (changed && row.status === "confirmed") {
    later(async () => {
      const details = await bookingDetails(s, appointment);
      await s.notify.canceled(details, by, refundedCents, by === "customer" ? await teamTokens(s, details) : await customerTokens(s, appointment));
    });
  }
  return { refundedCents };
}

/** Sends due reminders. Each is claimed before sending, so none goes out twice. */
export async function sendReminders(s: Services): Promise<number> {
  const now = s.now();
  const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);
  const claim = (column: "reminderSentAt" | "reminder2hSentAt", hours: number, after: number) =>
    withSystem(s.db, (tx) =>
      tx
        .update(appointments)
        .set({ [column]: now })
        .where(
          and(
            eq(appointments.status, "confirmed"),
            isNull(appointments[column]),
            gt(appointments.startDatetime, inHours(after)),
            lte(appointments.startDatetime, inHours(hours)),
            // Booked inside the window: the confirmation just went out, so skip this one.
            lte(appointments.createdAt, new Date(now.getTime() - 3_600_000)),
          ),
        )
        .returning(),
    );
  const due = [
    ...(await claim("reminderSentAt", 24, 2)).map((row) => ({ row, hours: 24 as const })),
    ...(await claim("reminder2hSentAt", 2, 0)).map((row) => ({ row, hours: 2 as const })),
  ];
  for (const { row, hours } of due) {
    try {
      await s.notify.reminder(await bookingDetails(s, row), hours, await customerTokens(s, row));
    } catch (error) {
      console.error(`Reminder failed for booking ${row.id}:`, error);
    }
  }
  return due.length;
}
