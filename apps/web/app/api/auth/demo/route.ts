import { createHash, timingSafeEqual } from "node:crypto";
import { schema, withSystem } from "@rivbend/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { api } from "@/lib/server/api";
import { config } from "@/lib/server/config";
import { AppError } from "@/lib/server/errors";
import { startSession } from "@/lib/server/session";

/** Fingerprint of the link's key. The key itself is never stored. Replace this to cancel the link. */
const KEY_SHA256 = "8a89fce16e3a897e7ffb42036b8649cd50c7101feeb1bd2a5a45d84877a50b04";
/** The only login this can open: the made-up owner of the sample shop. */
const SAMPLE_OWNER = "marcus@mainstreetbarber.example.com";

/** A link that opens the sample shop's owner portal without a password. Test servers only. */
export const GET = api({ access: "public", query: z.object({ key: z.string().max(200).default("") }), limit: 30 }, async ({ s, query }) => {
  const given = createHash("sha256").update(query.key).digest();
  if (!config.isTestServer || !timingSafeEqual(given, Buffer.from(KEY_SHA256, "hex"))) throw new AppError(404, "Not found.", "not_found");
  const [owner] = await withSystem(s.db, (tx) =>
    tx.select().from(schema.users).where(and(eq(schema.users.email, SAMPLE_OWNER), eq(schema.users.role, "owner"))),
  );
  if (!owner) throw new AppError(404, "The sample shop is not on this server.", "not_found");
  await startSession(owner);
  return new Response(null, { status: 303, headers: { location: `${config.baseUrl}/dashboard`, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
});
