import { businessPatchSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { updateBusiness } from "@/lib/server/businesses";

export const PATCH = api({ access: "owner", body: businessPatchSchema }, ({ s, member, body }) => updateBusiness(s.db, member.tenantId, body));
