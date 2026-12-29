import { signupSchema } from "@rivbend/shared";
import { signUp } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { signedIn } from "@/lib/server/signed-in";

export const POST = api({ access: "public", body: signupSchema, limit: 10 }, async ({ s, body, request }) => signedIn(request, await signUp(s.db, body)));
