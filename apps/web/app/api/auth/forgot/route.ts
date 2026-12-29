import { emailSchema } from "@rivbend/shared";
import { z } from "zod";
import { requestPasswordReset } from "@/lib/server/accounts";
import { api } from "@/lib/server/api";
import { rateLimit } from "@/lib/server/rate-limit";

export const POST = api({ access: "public", body: z.object({ email: emailSchema }), limit: 10 }, async ({ s, body, later }) => {
  rateLimit(`forgot ${body.email}`, 3, 3600);
  // Sent afterwards, so the reply takes the same time whether or not the account exists.
  later(() => requestPasswordReset(s, body.email));
});
