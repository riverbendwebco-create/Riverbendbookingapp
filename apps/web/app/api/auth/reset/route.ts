import { passwordSchema } from "@rivbend/shared";
import { z } from "zod";
import { resetPassword } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { signedIn } from "@/lib/server/signed-in";

const body = z.object({ token: z.string().max(2000), password: passwordSchema });

export const POST = api({ access: "public", body, limit: 10 }, async ({ s, body, request }) =>
  signedIn(request, await resetPassword(s.db, body.token, body.password)),
);
