import { loginSchema } from "@rivbend/shared";
import { signIn } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { rateLimit } from "@/lib/server/rate-limit";
import { signedIn } from "@/lib/server/signed-in";

export const POST = api({ access: "public", body: loginSchema, limit: 30 }, async ({ s, body, request }) => {
  // Also per account, so guessing from many addresses does not help.
  rateLimit(`login ${body.email}`, 10, 600);
  return signedIn(request, await signIn(s.db, body.email, body.password));
});
