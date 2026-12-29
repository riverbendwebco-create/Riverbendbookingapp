import { z } from "zod";
import { api } from "@/lib/server/api";
import { manageUrl, notifyConfirmed, type BookingClaims } from "@/lib/server/bookings";
import { AppError } from "@/lib/server/errors";
import { payForBooking } from "@/lib/server/payments";
import { verify } from "@/lib/server/signed";

const body = z.object({ sourceId: z.string().min(1).max(500), attemptId: z.uuid() });

export const POST = api<{ token: string }, "public", typeof body>({ access: "public", body, limit: 15 }, async ({ s, params, body, later }) => {
  const claims = await verify<BookingClaims>("pay", params.token);
  if (!claims) throw new AppError(404, "This payment link has expired. Please book again.");
  const { appointment, newlyConfirmed } = await payForBooking(s, claims.tenantId, claims.appointmentId, body);
  if (newlyConfirmed) later(() => notifyConfirmed(s, appointment));
  return { status: "confirmed", manageUrl: await manageUrl(appointment) };
});
