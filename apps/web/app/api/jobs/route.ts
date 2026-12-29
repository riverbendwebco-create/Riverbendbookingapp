import { createHash, timingSafeEqual } from "node:crypto";
import { api } from "@/lib/server/api";
import { syncAllSubscriptions } from "@/lib/server/billing";
import { sendReminders } from "@/lib/server/bookings";
import { config } from "@/lib/server/config";
import { AppError } from "@/lib/server/errors";
import { refreshAllSellers } from "@/lib/server/payments";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Called every 10 minutes by the scheduler. */
export const POST = api({ access: "public" }, async ({ s, request }) => {
  const sent = request.headers.get("x-jobs-secret") ?? "";
  if (!timingSafeEqual(digest(sent), digest(config.jobsSecret))) throw new AppError(403, "Not allowed");
  const now = s.now();
  const daily = now.getUTCHours() === 9 && now.getUTCMinutes() < 10;
  return {
    reminders: await sendReminders(s),
    tokensRefreshed: await refreshAllSellers(s),
    subscriptionsSynced: daily ? await syncAllSubscriptions(s) : 0,
  };
});
