import { api } from "@/lib/server/api";
import { AppError } from "@/lib/server/errors";
import { receiveSquareWebhook } from "@/lib/server/webhook";

export const POST = api({ access: "public" }, async ({ s, request }) => {
  const raw = await request.text();
  if (raw.length > 1_000_000) throw new AppError(413, "Too large");
  return { result: await receiveSquareWebhook(s, raw, request.headers.get("x-square-hmacsha256-signature")) };
});
