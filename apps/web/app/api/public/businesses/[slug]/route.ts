import { api } from "@/lib/server/api";
import { publicBusiness } from "@/lib/server/businesses";

export const GET = api<{ slug: string }, "public">({ access: "public" }, ({ s, params }) => publicBusiness(s.db, params.slug, s.trialDays, s.now()));
