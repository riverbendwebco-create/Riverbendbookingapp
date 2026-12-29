import { api } from "@/lib/server/api";
import { dashboard } from "@/lib/server/businesses";

export const GET = api({ access: "member" }, async ({ s, member }) => ({ role: member.role, ...(await dashboard(s.db, member.tenantId, s.trialDays, s.now())) }));
