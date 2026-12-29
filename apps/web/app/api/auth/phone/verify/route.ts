import { phoneCodeSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { checkCode } from "@/lib/server/phone-login";
import { signedIn } from "@/lib/server/signed-in";

export const POST = api({ access: "public", body: phoneCodeSchema, limit: 30 }, async ({ s, body, request }) => signedIn(request, await checkCode(s, body.phone, body.code)));
