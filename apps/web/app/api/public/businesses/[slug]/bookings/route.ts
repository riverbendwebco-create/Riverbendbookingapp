import { bookingInputSchema, formatPhone } from "@rivbend/shared";
import { rememberName } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { book } from "@/lib/server/bookings";
import { tenantIdBySlug } from "@/lib/server/businesses";

export const POST = api<{ slug: string }, "public", typeof bookingInputSchema>(
  { access: "public", body: bookingInputSchema, limit: 20 },
  async ({ s, params, body, user, later }) => {
    // The number they proved is theirs, whatever the request says.
    const input = { ...body, customerPhone: user?.phoneLogin ? formatPhone(user.phoneLogin) : body.customerPhone };
    const result = await book(s, await tenantIdBySlug(s.db, params.slug), input, user?.id ?? null, later);
    if (user?.phoneLogin) await rememberName(s.db, user, body.customerName);
    return { ...result, emailed: Boolean(body.customerEmail && process.env.RESEND_API_KEY) };
  },
);
