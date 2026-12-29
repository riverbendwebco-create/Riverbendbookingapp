import { getAvailability } from "@rivbend/db";
import { z } from "zod";
import { api } from "@/lib/server/api";
import { tenantIdBySlug } from "@/lib/server/businesses";

const query = z.object({
  serviceId: z.uuid(),
  staffId: z.uuid().optional(),
  from: z.iso.date(),
  days: z.coerce.number().int().min(1).max(31).default(7),
});

export const GET = api<{ slug: string }, "public", never, typeof query>({ access: "public", query, limit: 600 }, async ({ s, params, query }) => {
  const tenantId = await tenantIdBySlug(s.db, params.slug);
  const { timeZone, days } = await getAvailability(
    s.db,
    tenantId,
    { serviceId: query.serviceId, staffId: query.staffId ?? null, from: query.from, days: query.days, includeTaken: true },
    { trialDays: s.trialDays, now: s.now() },
  );
  return {
    timeZone,
    days: days.map((d) => {
      // Half hours keep the calendar easy to read. Quarter hours show only when they are all that's left.
      const halves = d.slots.filter((x) => /:[03]0$/.test(x.time));
      const shown = halves.some((x) => x.staffIds.length > 0) || !d.slots.some((x) => x.staffIds.length > 0) ? halves : d.slots;
      return { date: d.date, slots: shown.map((x) => ({ start: x.start, time: x.time, open: x.staffIds.length > 0 })) };
    }),
  };
});
