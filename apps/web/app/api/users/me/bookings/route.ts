import { api } from "@/lib/server/api";
import { manageUrl } from "@/lib/server/bookings";
import { customerBookings } from "@/lib/server/businesses";

export const GET = api({ access: "user" }, async ({ s, user }) => {
  const rows = await customerBookings(s.db, user.id);
  return {
    bookings: await Promise.all(
      rows.map(async ({ a, t, staff, service }) => ({
        id: a.id,
        businessName: t.businessName,
        slug: t.slug,
        timezone: t.timezone,
        staffName: staff,
        serviceName: service,
        start: a.startDatetime,
        priceCents: a.priceCents,
        paidCents: a.depositPaidCents,
        status: a.status,
        manageToken: (await manageUrl(a)).split("/").pop(),
      })),
    ),
  };
});
