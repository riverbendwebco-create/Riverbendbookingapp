import { api } from "@/lib/server/api";
import { disconnectSquare } from "@/lib/server/payments";

export const POST = api({ access: "owner" }, ({ s, member }) => disconnectSquare(s, member.tenantId));
