import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { api } from "@/lib/server/api";
import { config } from "@/lib/server/config";
import { sign } from "@/lib/server/signed";

export const GET = api({ access: "owner" }, async ({ s, user, member }) => {
  void config.tokenEncryptionKey; // Fail now rather than after the owner has approved access.
  const nonce = randomBytes(16).toString("base64url");
  (await cookies()).set("rivbend_square", nonce, {
    httpOnly: true, sameSite: "lax", secure: config.baseUrl.startsWith("https://"), path: "/api/square/oauth", maxAge: 600,
  });
  const state = await sign("square-oauth", { sub: user.id, tenantId: member.tenantId, nonce }, "10m");
  return new Response(null, { status: 303, headers: { Location: s.square.authorizeUrl(state) } });
});
