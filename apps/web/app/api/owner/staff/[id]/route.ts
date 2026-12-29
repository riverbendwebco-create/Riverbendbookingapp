import { staffInputSchema, staffOffersSchema, weekScheduleSchema } from "@rivbend/shared";
import { z } from "zod";
import { api } from "@/lib/server/api";
import { updateStaff } from "@/lib/server/businesses";

const body = z.object({
  profile: staffInputSchema.optional(),
  shifts: weekScheduleSchema.optional(),
  offers: staffOffersSchema.optional(),
});

export const PATCH = api<{ id: string }, "owner", typeof body>({ access: "owner", body }, ({ s, member, params, body }) =>
  updateStaff(s.db, member.tenantId, params.id, body),
);
