import { setBookingStatus } from "@rivbend/db";
import { z } from "zod";
import { api } from "@/lib/server/api";
import { cancelBooking } from "@/lib/server/bookings";
import { AppError } from "@/lib/server/errors";
import { loadAppointment } from "@/lib/server/payments";

const body = z.object({ status: z.enum(["completed", "no_show", "canceled"]), refund: z.boolean().default(true) });

export const PATCH = api<{ id: string }, "member", typeof body>({ access: "member", body }, async ({ s, member, params, body, later }) => {
  const row = await loadAppointment(s, member.tenantId, z.uuid().parse(params.id));
  if (member.role === "staff" && row.staffId !== member.staffId) throw new AppError(403, "You can only change your own bookings.");
  if (body.status === "canceled") return cancelBooking(s, member.tenantId, row.id, "business", { refund: body.refund }, later);
  await setBookingStatus(s.db, member.tenantId, row.id, body.status);
});
