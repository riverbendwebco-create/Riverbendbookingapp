import { schema, withTenant } from "@rivbend/db";
import { eq } from "drizzle-orm";
import { api } from "@/lib/server/api";
import { config } from "@/lib/server/config";
import { AppError } from "@/lib/server/errors";
import { sign } from "@/lib/server/signed";

/** A link the owner sends to a team member themselves. */
export const POST = api<{ id: string }, "owner">({ access: "owner" }, async ({ s, member, params }) => {
  const [person] = await withTenant(s.db, member.tenantId, (tx) => tx.select().from(schema.staffMembers).where(eq(schema.staffMembers.id, params.id)));
  if (!person) throw new AppError(404, "Team member not found.");
  if (person.userId) throw new AppError(409, `${person.displayName} already has a login.`);
  return { url: `${config.baseUrl}/join/${await sign("invite", { tenantId: member.tenantId, staffId: person.id }, "7d")}` };
});
