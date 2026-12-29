import { api } from "@/lib/server/api";
import { removeTimeOff } from "@/lib/server/businesses";

export const DELETE = api<{ id: string }, "owner">({ access: "owner" }, ({ s, member, params }) => removeTimeOff(s.db, member.tenantId, params.id));
