import { z } from "zod";
import { api } from "@/lib/server/api";
import { searchBusinesses } from "@/lib/server/businesses";

export const GET = api({ access: "public", query: z.object({ q: z.string().trim().max(100).default("") }), limit: 300 }, async ({ s, query }) => ({
  businesses: await searchBusinesses(s.db, query.q, s.trialDays, s.now()),
}));
