import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";
import { AppError } from "./errors";

const APPLE = "https://appleid.apple.com";
let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

/** Checks an identity token from the app against Apple's published keys. */
export async function verifyAppleIdentity(identityToken: string): Promise<{ sub: string; email: string | null }> {
  const audience = process.env.APPLE_BUNDLE_ID;
  if (!audience) throw new AppError(503, "Sign in with Apple is not set up yet.");
  keys ??= createRemoteJWKSet(new URL(`${APPLE}/auth/keys`));
  try {
    const { payload } = await jwtVerify(identityToken, keys, { issuer: APPLE, audience, algorithms: ["RS256"] });
    const verified = payload.email_verified === true || payload.email_verified === "true";
    return { sub: payload.sub!, email: verified && typeof payload.email === "string" ? payload.email : null };
  } catch {
    throw new AppError(401, "Apple sign-in didn't work. Please try again.");
  }
}

/** Apple requires apps to end the Apple sign-in link when an account is deleted. */
export async function revokeApple(authorizationCode: string): Promise<void> {
  const { APPLE_TEAM_ID: team, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY: pem, APPLE_BUNDLE_ID: clientId } = process.env;
  if (!team || !keyId || !pem || !clientId) throw new Error("Apple keys are not set");
  const secret = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(team)
    .setSubject(clientId)
    .setAudience(APPLE)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await importPKCS8(pem.replace(/\\n/g, "\n"), "ES256"));
  const post = async (path: string, form: Record<string, string>) => {
    const res = await fetch(`${APPLE}${path}`, {
      method: "POST",
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, ...form }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Apple answered ${res.status}`);
    return res;
  };
  const tokens = (await (await post("/auth/token", { code: authorizationCode, grant_type: "authorization_code" })).json()) as { refresh_token: string };
  await post("/auth/revoke", { token: tokens.refresh_token, token_type_hint: "refresh_token" });
}
