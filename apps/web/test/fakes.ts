import type { Database } from "@rivbend/db";
import { AppError } from "@/lib/server/errors";
import { createNotifier, type Email } from "@/lib/server/notify";
import type { Services } from "@/lib/server/services";
import type { InvoiceSnapshot, SquareGateway, SubscriptionSnapshot } from "@/lib/server/square";

/** A tiny in-memory Square that keeps its promises about idempotency keys. */
export function fakeSquare() {
  const subs = new Map<string, SubscriptionSnapshot & { customerId: string }>();
  const invoices = new Map<string, InvoiceSnapshot>();
  const state = { subs, invoices, declineNext: false };
  let n = 0;
  const gateway: SquareGateway = {
    createCustomer: async ({ tenantId }) => `cust-${tenantId}`,
    createCard: async () => {
      if (state.declineNext) {
        state.declineNext = false;
        throw new AppError(402, "declined", "card_declined");
      }
      return `card-${++n}`;
    },
    createSubscription: async ({ customerId, startDate }) => {
      const id = `sub-${++n}`;
      subs.set(id, { id, customerId, status: startDate ? "PENDING" : "ACTIVE", startDate, canceledDate: null, chargedThroughDate: null, latestInvoiceId: null });
      return id;
    },
    findSubscription: async (customerId) => {
      const mine = [...subs.values()].filter((s) => s.customerId === customerId);
      return mine.find((s) => s.status !== "CANCELED") ?? mine.at(-1) ?? null;
    },
    getInvoice: async (id) => invoices.get(id)!,
    setSubscriptionCard: async () => {},
    cancelSubscription: async (id) => {
      subs.get(id)!.canceledDate = "2027-02-28";
    },
  };
  return { gateway, state };
}

export function fakeServices(db: Database, now: Date) {
  const square = fakeSquare();
  const emails: Email[] = [];
  const texts: { to: string; body: string }[] = [];
  const pushes: { tokens: string[]; title: string }[] = [];
  const clock = { now };
  const services: Services = {
    db,
    square: square.gateway,
    trialDays: 14,
    now: () => clock.now,
    notify: createNotifier({
      email: async (e) => void emails.push(e),
      text: async (to, body) => void texts.push({ to, body }),
      push: async (tokens, p) => void (tokens.length && pushes.push({ tokens, title: p.title })),
    }),
  };
  return { services, square: square.state, emails, texts, pushes, clock };
}
