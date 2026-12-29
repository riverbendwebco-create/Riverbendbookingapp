import { z } from "zod";
import { deleteAccount, membershipOf } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { revokeApple } from "@/lib/server/apple";
import { AppError } from "@/lib/server/errors";
import { endSession } from "@/lib/server/session";

export const GET = api({ access: "user" }, async ({ s, user }) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  usesApple: user.appleSub !== null,
  membership: await membershipOf(s.db, user.id),
}));

const body = z.object({
  /** Typed by the person, so a stray tap cannot delete an account. */
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm." }),
  appleAuthorizationCode: z.string().max(5000).nullish(),
});

export const DELETE = api({ access: "user", body, limit: 10 }, async ({ s, user, body }) => {
  if (user.role === "super_admin") throw new AppError(403, "Admin accounts can't be deleted here.");
  await deleteAccount(s, user);
  if (body.appleAuthorizationCode) await revokeApple(body.appleAuthorizationCode).catch((e) => console.error("Apple revoke failed:", e));
  await endSession();
});
