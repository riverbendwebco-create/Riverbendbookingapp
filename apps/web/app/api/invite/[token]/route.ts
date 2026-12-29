import { pgErrorCode, schema, withSystem } from "@rivbend/db";
import { and, eq, isNull } from "drizzle-orm";
import { workEmail } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { AppError } from "@/lib/server/errors";
import { verify } from "@/lib/server/signed";

/** A team member accepts the owner's invitation and gets their own login. */
export const POST = api<{ token: string }, "user">({ access: "user", limit: 20 }, async ({ s, params, user }) => {
  workEmail(user);
  const claims = await verify<{ tenantId: string; staffId: string }>("invite", params.token);
  if (!claims) throw new AppError(410, "This invitation has expired. Ask the owner for a new one.");
  await withSystem(s.db, async (tx) => {
    const { staffMembers, users } = schema;
    const [row] = await tx
      .update(staffMembers)
      .set({ userId: user.id })
      .where(and(eq(staffMembers.id, claims.staffId), eq(staffMembers.tenantId, claims.tenantId), isNull(staffMembers.userId)))
      .returning({ id: staffMembers.id });
    if (!row) throw new AppError(410, "This invitation was already used.");
    if (user.role === "customer") await tx.update(users).set({ role: "staff" }).where(eq(users.id, user.id));
  }).catch((error) => {
    if (pgErrorCode(error) === "23505") throw new AppError(409, "You're already on this team.");
    throw error;
  });
});
