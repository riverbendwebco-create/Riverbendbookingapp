import { staffInputSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { createStaff } from "@/lib/server/businesses";

export const POST = api({ access: "owner", body: staffInputSchema }, async ({ s, member, body }) => ({ id: await createStaff(s.db, member.tenantId, body) }));
