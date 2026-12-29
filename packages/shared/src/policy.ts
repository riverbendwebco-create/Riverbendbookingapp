import type { SubscriptionStatus } from "./constants";

/** Customers can book online only while the business is paid up or in its trial. */
export function isBookingOpen(
  tenant: { subscriptionStatus: SubscriptionStatus; squareSubscriptionId: string | null; createdAt: Date },
  trialDays: number,
  now: Date,
): boolean {
  if (tenant.subscriptionStatus === "active") return true;
  if (tenant.subscriptionStatus !== "trialing") return false;
  // With a card on file Square ends the trial. Without one it ends by itself.
  return tenant.squareSubscriptionId !== null || now < trialEndsAt(tenant.createdAt, trialDays);
}

export function trialEndsAt(createdAt: Date, trialDays: number): Date {
  return new Date(createdAt.getTime() + trialDays * 86_400_000);
}
