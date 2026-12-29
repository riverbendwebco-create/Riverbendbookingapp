import { phoneCodeRequestSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { sendCode } from "@/lib/server/phone-login";

export const POST = api({ access: "public", body: phoneCodeRequestSchema, limit: 15 }, ({ s, body }) => sendCode(s, body.phone));
