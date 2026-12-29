import { schema, withSystem } from "@rivbend/db";
import { eq } from "drizzle-orm";
import { api } from "@/lib/server/api";
import { bearerToken, endSession } from "@/lib/server/session";

export const POST = api({ access: "public" }, async ({ s, user }) => {
  // The phone that signs out should stop getting this person's alerts.
  if (user && (await bearerToken())) {
    await withSystem(s.db, (tx) => tx.update(schema.users).set({ pushToken: null }).where(eq(schema.users.id, user.id)));
  }
  await endSession();
});
