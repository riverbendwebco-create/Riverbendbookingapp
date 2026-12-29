import { schema, withSystem } from "@rivbend/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { api } from "@/lib/server/api";

const body = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[.{1,200}\]$/) });

export const PUT = api({ access: "user", body }, async ({ s, user, body }) => {
  await withSystem(s.db, async (tx) => {
    // One phone, one person: whoever signed in last gets its alerts.
    await tx.update(schema.users).set({ pushToken: null }).where(eq(schema.users.pushToken, body.token));
    await tx.update(schema.users).set({ pushToken: body.token }).where(eq(schema.users.id, user.id));
  });
});
