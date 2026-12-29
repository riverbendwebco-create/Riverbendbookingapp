import { timeOffSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { addTimeOff } from "@/lib/server/businesses";

export const POST = api({ access: "owner", body: timeOffSchema }, ({ s, member, body }) => addTimeOff(s.db, member.tenantId, body));
