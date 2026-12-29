import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { createSession, membershipOf, userFromSession, type User } from "./accounts";
import { config } from "./config";
import { getDb } from "./db";

const secure = () => config.baseUrl.startsWith("https://");
/** The __Host- prefix stops other subdomains from setting this cookie. It needs HTTPS. */
const cookieName = () => (secure() ? "__Host-rivbend" : "rivbend");

export async function startSession(user: User): Promise<string> {
  const token = await createSession(user);
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secure(),
    path: "/",
    maxAge: 30 * 86_400,
  });
  return token;
}

export async function endSession(): Promise<void> {
  (await cookies()).set(cookieName(), "", { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: 0 });
}

/** The app sends its token in a header. Browsers use the cookie. */
export const bearerToken = async () => (await headers()).get("authorization")?.match(/^Bearer (.+)$/)?.[1] ?? null;

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await bearerToken()) ?? (await cookies()).get(cookieName())?.value;
  return token ? userFromSession(getDb(), token) : null;
});

export const currentMembership = cache(async () => {
  const user = await currentUser();
  return user ? membershipOf(getDb(), user.id) : null;
});
