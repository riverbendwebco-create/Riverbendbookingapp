import { ownerBookingSchema } from "@rivbend/shared";
import { z } from "zod";
import { api } from "@/lib/server/api";
import { bookByOwner } from "@/lib/server/bookings";
import { listAppointments } from "@/lib/server/businesses";
import { AppError } from "@/lib/server/errors";

const instant = z.iso.datetime({ offset: true }).pipe(z.coerce.date());
const query = z.object({ from: instant, to: instant }).refine((q) => q.to.getTime() - q.from.getTime() <= 45 * 86_400_000, "Choose 45 days or less");

export const GET = api({ access: "member", query }, async ({ s, member, query }) => ({
  appointments: await listAppointments(s.db, member, query.from, query.to),
}));

export const POST = api({ access: "member", body: ownerBookingSchema }, async ({ s, member, body, later }) => {
  if (member.role === "staff" && body.staffId !== member.staffId) throw new AppError(403, "You can only add your own bookings.");
  return { id: (await bookByOwner(s, member.tenantId, body, later)).id };
});
