import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { schema, withSystem } from "@rivbend/db";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { User } from "./accounts";
import { config, NotConfiguredError } from "./config";
import { AppError } from "./errors";
import { rateLimit } from "./rate-limit";
import type { Services } from "./services";

const { phoneCodes, users } = schema;
const LASTS_MINS = 10;
const MAX_TRIES = 5;

const hash = (phone: string, code: string) => createHmac("sha256", config.sessionSecret).update(`phone-code:${phone}:${code}`).digest("base64url");

/**
 * Texts a sign-in code. While texting is off on a test server, the code comes
 * back in the reply instead, so anyone there can sign in as any number. A live
 * server without texting refuses.
 */
export async function sendCode(s: Services, phone: string): Promise<{ testCode?: string }> {
  // Per number, and overall, because every text costs money.
  rateLimit(`code ${phone}`, 5, 600);
  rateLimit("codes", 300, 3600);
  const showCode = !config.texting.on;
  if (showCode && !config.isTestServer) throw new NotConfiguredError("Phone sign-in needs SMS_ENABLED and the TWILIO settings.");

  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const row = { codeHash: hash(phone, code), tries: 0, expiresAt: new Date(s.now().getTime() + LASTS_MINS * 60_000) };
  await withSystem(s.db, async (tx) => {
    await tx.delete(phoneCodes).where(lt(phoneCodes.expiresAt, s.now())); // Don't keep numbers nobody confirmed.
    await tx.insert(phoneCodes).values({ phone, ...row }).onConflictDoUpdate({ target: phoneCodes.phone, set: row });
  });
  if (showCode) return { testCode: code };
  await s.notify.text(phone, `Your Rivbend code is ${code}. It works for ${LASTS_MINS} minutes. Don't share it.`);
  return {};
}

/** Signs in, making a customer account the first time. Never opens an owner or staff account. */
export async function checkCode(s: Services, phone: string, code: string): Promise<User> {
  const wrong = new AppError(401, "That code isn't right, or it has expired. Check it or get a new one.", "bad_code");
  // Counted before checking, so guesses sent at the same moment all count.
  const [row] = await withSystem(s.db, (tx) =>
    tx
      .update(phoneCodes)
      .set({ tries: sql`${phoneCodes.tries} + 1` })
      .where(and(eq(phoneCodes.phone, phone), gt(phoneCodes.expiresAt, s.now()), lt(phoneCodes.tries, MAX_TRIES)))
      .returning(),
  );
  const given = hash(phone, code);
  if (!row || !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(given))) throw wrong;
  return withSystem(s.db, async (tx) => {
    const used = await tx.delete(phoneCodes).where(and(eq(phoneCodes.phone, phone), eq(phoneCodes.codeHash, given))).returning();
    if (used.length === 0) throw wrong; // Already used.
    await tx.insert(users).values({ phoneLogin: phone, phone, fullName: "" }).onConflictDoNothing({ target: users.phoneLogin });
    const [user] = await tx.select().from(users).where(eq(users.phoneLogin, phone));
    return user!;
  });
}
