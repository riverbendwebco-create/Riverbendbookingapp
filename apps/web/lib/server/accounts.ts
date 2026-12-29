import { createHash } from "node:crypto";
import { hashPassword, pgErrorCode, schema, verifyPassword, withSystem, type Database } from "@rivbend/db";
import type { z } from "zod";
import type { signupSchema } from "@rivbend/shared";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { cancelBooking } from "./bookings";
import { cancelSubscription } from "./billing";
import { config } from "./config";
import { AppError } from "./errors";
import { disconnectSquare } from "./payments";
import type { Services } from "./services";
import { sign, verify } from "./signed";

const { appointments, staffMembers, tenants, users } = schema;
export type User = typeof users.$inferSelect;

export interface Membership {
  tenantId: string;
  role: "owner" | "staff";
  /** The signed-in person's own staff row, if they have one. */
  staffId: string | null;
}

/** Changes when the password changes, which signs out every device and spends reset links. */
const fingerprint = (user: User) => createHash("sha256").update(`${user.id}:${user.passwordHash ?? ""}`).digest("base64url").slice(0, 16);

export const createSession = (user: User) => sign("session", { sub: user.id, fp: fingerprint(user) }, "30d");

export async function userFromSession(db: Database, token: string): Promise<User | null> {
  const claims = await verify<{ sub: string; fp: string }>("session", token);
  if (!claims) return null;
  const [user] = await withSystem(db, (tx) => tx.select().from(users).where(eq(users.id, claims.sub)));
  return user && fingerprint(user) === claims.fp ? user : null;
}

const byEmail = async (db: Database, email: string): Promise<User | undefined> =>
  (await withSystem(db, (tx) => tx.select().from(users).where(sql`lower(${users.email}) = ${email.toLowerCase()}`)))[0];

async function insertUser(db: Database, values: typeof users.$inferInsert): Promise<User> {
  try {
    const [user] = await withSystem(db, (tx) => tx.insert(users).values(values).returning());
    return user!;
  } catch (error) {
    if (pgErrorCode(error) === "23505") throw new AppError(409, "An account with that email already exists. Please sign in.", "email_taken");
    throw error;
  }
}

export async function signUp(db: Database, input: z.infer<typeof signupSchema>): Promise<User> {
  return insertUser(db, { fullName: input.fullName, email: input.email, passwordHash: await hashPassword(input.password) });
}

let decoy: Promise<string> | undefined;

export async function signIn(db: Database, email: string, password: string): Promise<User> {
  const user = await byEmail(db, email);
  // Always check a hash, so timing does not reveal which emails have accounts.
  decoy ??= hashPassword("not a real password");
  const ok = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  if (!user?.passwordHash || !ok) throw new AppError(401, "That email and password don't match.", "bad_login");
  return user;
}

/** `identity` must already be verified against Apple's keys. */
export async function signInWithApple(
  db: Database,
  identity: { sub: string; email: string | null },
  fullName: string | null,
  current: User | null,
): Promise<User> {
  const [known] = await withSystem(db, (tx) => tx.select().from(users).where(eq(users.appleSub, identity.sub)));
  if (known) return known;
  if (current) {
    const [linked] = await withSystem(db, (tx) => tx.update(users).set({ appleSub: identity.sub }).where(eq(users.id, current.id)).returning());
    return linked!;
  }
  if (!identity.email) throw new AppError(400, "Apple did not share an email address. Please create an account with email instead.");
  // Not linked automatically: whoever made the existing account never proved they own the email.
  return insertUser(db, { email: identity.email.toLowerCase(), appleSub: identity.sub, fullName: fullName?.trim() || "Rivbend customer" });
}

/** Running a business or joining a team needs an email account, because phone sign-in is only for customers. */
export function workEmail(user: User): string {
  if (!user.email) throw new AppError(403, "Create an account with an email and password for that.", "email_needed");
  return user.email;
}

/** Phone customers give their name with their first booking. */
export async function rememberName(db: Database, user: User, fullName: string): Promise<void> {
  if (user.fullName !== fullName) await withSystem(db, (tx) => tx.update(users).set({ fullName }).where(eq(users.id, user.id)));
}

/** Says nothing about whether the account exists. */
export async function requestPasswordReset(s: Services, email: string): Promise<void> {
  const user = await byEmail(s.db, email);
  if (!user?.email) return;
  const token = await sign("reset", { sub: user.id, fp: fingerprint(user) }, "30m");
  await s.notify.email({
    to: user.email,
    subject: "Reset your Rivbend password",
    lines: ["Use this link to choose a new password. It works once and expires in 30 minutes.", "If you didn't ask for this, you can ignore this email."],
    button: { label: "Choose a new password", url: `${config.baseUrl}/reset/${token}` },
  });
}

export async function resetPassword(db: Database, token: string, password: string): Promise<User> {
  const claims = await verify<{ sub: string; fp: string }>("reset", token);
  const [user] = claims ? await withSystem(db, (tx) => tx.select().from(users).where(eq(users.id, claims.sub))) : [];
  if (!user || fingerprint(user) !== claims!.fp) throw new AppError(400, "This link has expired or was already used. Please ask for a new one.");
  const passwordHash = await hashPassword(password);
  const [updated] = await withSystem(db, (tx) => tx.update(users).set({ passwordHash }).where(eq(users.id, user.id)).returning());
  return updated!;
}

/** The business this person runs or works at. Owners come first. */
export async function membershipOf(db: Database, userId: string): Promise<Membership | null> {
  return withSystem(db, async (tx) => {
    const [owned] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.ownerUserId, userId)).orderBy(asc(tenants.createdAt)).limit(1);
    const [staff] = await tx
      .select({ id: staffMembers.id, tenantId: staffMembers.tenantId })
      .from(staffMembers)
      .where(and(eq(staffMembers.userId, userId), eq(staffMembers.isActive, true), owned ? eq(staffMembers.tenantId, owned.id) : undefined))
      .limit(1);
    if (owned) return { tenantId: owned.id, role: "owner", staffId: staff?.id ?? null };
    return staff ? { tenantId: staff.tenantId, role: "staff", staffId: staff.id } : null;
  });
}

/**
 * Deletes an account and everything personal in it. For an owner this also
 * ends the subscription, cancels and refunds upcoming bookings, and deletes
 * the business. Stops at the first failure, and is safe to run again.
 */
export async function deleteAccount(s: Services, user: User): Promise<void> {
  const owned = await withSystem(s.db, (tx) => tx.select().from(tenants).where(eq(tenants.ownerUserId, user.id)));
  for (const tenant of owned) {
    if (tenant.squareSubscriptionId && tenant.subscriptionStatus !== "canceled") await cancelSubscription(s, tenant.id);
    await cancelUpcoming(s, eq(appointments.tenantId, tenant.id), "business");
    await disconnectSquare(s, tenant.id);
    await withSystem(s.db, async (tx) => {
      await tx.delete(appointments).where(eq(appointments.tenantId, tenant.id));
      await tx.delete(tenants).where(eq(tenants.id, tenant.id));
    });
  }
  await cancelUpcoming(s, eq(appointments.customerUserId, user.id), "customer");
  await withSystem(s.db, async (tx) => {
    // Businesses keep the visit for their records, without the person's details.
    await tx
      .update(appointments)
      .set({ customerUserId: null, customerName: "Deleted customer", customerEmail: null, customerPhone: null, notes: null })
      .where(eq(appointments.customerUserId, user.id));
    await tx.delete(users).where(eq(users.id, user.id));
  });
}

async function cancelUpcoming(s: Services, which: ReturnType<typeof eq>, by: "business" | "customer") {
  const rows = await withSystem(s.db, (tx) =>
    tx
      .select({ id: appointments.id, tenantId: appointments.tenantId, start: appointments.startDatetime, window: tenants.cancellationWindowHours })
      .from(appointments)
      .innerJoin(tenants, eq(tenants.id, appointments.tenantId))
      .where(and(which, inArray(appointments.status, ["confirmed", "pending_payment"]), gt(appointments.startDatetime, s.now()))),
  );
  // Sent before the rows are deleted, because the messages need them.
  const messages: (() => Promise<void>)[] = [];
  for (const row of rows) {
    // A customer leaving late still cancels, but follows the shop's refund policy.
    const inTime = s.now().getTime() <= row.start.getTime() - row.window * 3_600_000;
    await cancelBooking(s, row.tenantId, row.id, by === "customer" && inTime ? "customer" : "business", { refund: by === "business" || inTime }, (m) => messages.push(m));
  }
  for (const send of messages) await send().catch((e) => console.error("Cancellation message failed:", e));
}
