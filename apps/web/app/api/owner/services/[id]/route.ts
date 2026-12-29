import { serviceInputSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { saveService } from "@/lib/server/businesses";

export const PUT = api<{ id: string }, "owner", typeof serviceInputSchema>({ access: "owner", body: serviceInputSchema }, async ({ s, member, params, body }) => ({
  id: await saveService(s.db, member.tenantId, params.id, body),
}));
