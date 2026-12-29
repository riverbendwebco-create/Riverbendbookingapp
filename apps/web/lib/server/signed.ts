import { jwtVerify, SignJWT, type JWTPayload } from "jose";
import { config } from "./config";

/** Each purpose is a separate audience, so a booking link can never act as a sign-in. */
export type Purpose = "session" | "pay" | "manage" | "reset" | "square-oauth" | "invite";

const key = () => new TextEncoder().encode(config.sessionSecret);

export function sign(purpose: Purpose, claims: JWTPayload, expiresIn: string | Date): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(`rivbend:${purpose}`)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key());
}

/** Null when the token is invalid, expired, or made for something else. */
export async function verify<T extends object>(purpose: Purpose, token: string): Promise<T | null> {
  const secret = key();
  try {
    const { payload } = await jwtVerify(token, secret, { audience: `rivbend:${purpose}`, algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}
