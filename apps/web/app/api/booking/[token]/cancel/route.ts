import { api } from "@/lib/server/api";
import { cancelBooking, type BookingClaims } from "@/lib/server/bookings";
import { AppError } from "@/lib/server/errors";
import { verify } from "@/lib/server/signed";

export const POST = api<{ token: string }, "public">({ access: "public", limit: 20 }, async ({ s, params, later }) => {
  const claims = await verify<BookingClaims>("manage", params.token);
  if (!claims) throw new AppError(404, "This booking link has expired.");
  return cancelBooking(s, claims.tenantId, claims.appointmentId, "customer", { refund: true }, later);
});
