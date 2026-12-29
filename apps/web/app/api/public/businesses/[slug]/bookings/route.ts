import { bookingInputSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { book } from "@/lib/server/bookings";
import { tenantIdBySlug } from "@/lib/server/businesses";

export const POST = api<{ slug: string }, "public", typeof bookingInputSchema>(
  { access: "public", body: bookingInputSchema, limit: 20 },
  async ({ s, params, body, user, later }) => book(s, await tenantIdBySlug(s.db, params.slug), body, user?.id ?? null, later),
);
