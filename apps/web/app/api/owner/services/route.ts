import { serviceInputSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { saveService } from "@/lib/server/businesses";

export const POST = api({ access: "owner", body: serviceInputSchema }, async ({ s, member, body }) => ({ id: await saveService(s.db, member.tenantId, null, body) }));
