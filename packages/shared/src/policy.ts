import type { SubscriptionStatus } from "./constants";
import type { PaymentChoice } from "./schemas";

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

/**
 * What to charge online, in cents. Without a connected Square account nothing
 * can be charged, so customers pay at the shop. Throws if the choice skips a
 * required deposit.
 */
export function amountDue(
  choice: PaymentChoice,
  price: { priceCents: number; depositCents: number | null },
  tenant: { requireDeposit: boolean; canTakePayments: boolean },
): number {
  if (!tenant.canTakePayments) return 0;
  const deposit = Math.min(price.depositCents ?? 0, price.priceCents);
  if (choice === "full") return price.priceCents;
  if (choice === "deposit") return deposit;
  if (tenant.requireDeposit && deposit > 0) throw new DepositRequiredError();
  return 0;
}

export class DepositRequiredError extends Error {
  constructor() {
    super("This business needs a deposit to book.");
  }
}
