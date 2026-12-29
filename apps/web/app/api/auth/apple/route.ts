import { z } from "zod";
import { signInWithApple } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { verifyAppleIdentity } from "@/lib/server/apple";
import { signedIn } from "@/lib/server/signed-in";

const body = z.object({ identityToken: z.string().max(5000), fullName: z.string().max(120).nullish() });

export const POST = api({ access: "public", body, limit: 20 }, async ({ s, body, user, request }) =>
  signedIn(request, await signInWithApple(s.db, await verifyAppleIdentity(body.identityToken), body.fullName ?? null, user)),
);
