import type { Database } from "@rivbend/db";
import { AppError } from "@/lib/server/errors";
import { createNotifier, type Email } from "@/lib/server/notify";
import type { Services } from "@/lib/server/services";
import type { InvoiceSnapshot, SquareGateway, SubscriptionSnapshot } from "@/lib/server/square";

/** A tiny in-memory Square that keeps its promises about idempotency keys. */
export function fakeSquare() {
  const subs = new Map<string, SubscriptionSnapshot & { customerId: string }>();
  const invoices = new Map<string, InvoiceSnapshot>();
  const byKey = new Map<string, { id: string; status: string; amountCents: number }>();
  const refunds = new Map<string, { paymentId: string; amountCents: number }>();
  const state = { subs, invoices, refunds, payments: byKey, chargedWith: [] as string[], revoked: [] as string[], refreshes: 0, declineNext: false, refundsDown: false, tokenDays: 30, now: () => new Date() };
  let n = 0;
  const tokens = (label: string) => ({
    accessToken: `access-${label}`, refreshToken: "refresh-1", merchantId: "merchant-1", expiresAt: new Date(state.now().getTime() + state.tokenDays * 86_400_000),
  });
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
    authorizeUrl: (s) => `https://square.test/authorize?state=${s}`,
    exchangeCode: async () => tokens("0"),
    refreshTokens: async () => tokens(String(++state.refreshes)),
    revoke: async (t) => void state.revoked.push(t),
    mainLocationId: async () => "loc-1",
    charge: async (accessToken, { attemptId, amountCents }) => {
      if (state.declineNext) {
        state.declineNext = false;
        throw new AppError(402, "declined", "card_declined");
      }
      state.chargedWith.push(accessToken);
      if (!byKey.has(attemptId)) byKey.set(attemptId, { id: `pay-${++n}`, status: "COMPLETED", amountCents });
      return byKey.get(attemptId)!;
    },
    refund: async (_t, { key, paymentId, amountCents }) => {
      if (state.refundsDown) throw new Error("Square is down");
      refunds.set(key, { paymentId, amountCents });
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
  square.state.now = () => clock.now;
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
