import "server-only";
import { createSession, membershipOf, type User } from "./accounts";
import { getDb } from "./db";
import { startSession } from "./session";

/** Browsers get a cookie that page scripts cannot read. Only the app gets the token itself. */
export async function signedIn(request: Request, user: User) {
  const membership = await membershipOf(getDb(), user.id);
  const profile = { fullName: user.fullName, email: user.email, isAdmin: user.role === "super_admin", membership };
  if (request.headers.get("x-rivbend-client") === "mobile") return { ...profile, token: await createSession(user) };
  await startSession(user);
  return profile;
}
