import { SquareClient, SquareEnvironment, SquareError } from "square";
import { AppError } from "./errors";
import { config } from "./config";

export interface SubscriptionSnapshot {
  id: string;
  status: "PENDING" | "ACTIVE" | "CANCELED" | "DEACTIVATED" | "PAUSED" | "COMPLETED";
  startDate: string | null;
  canceledDate: string | null;
  chargedThroughDate: string | null;
  latestInvoiceId: string | null;
}
export interface InvoiceSnapshot {
  status: string;
  dueDate: string | null;
  publicUrl: string | null;
}
/** Everything Rivbend asks of Square, all for its own $25/month subscriptions. Tests swap in a fake. */
export interface SquareGateway {
  createCustomer(input: { tenantId: string; email: string; name: string; businessName: string }): Promise<string>;
  createCard(input: { customerId: string; sourceId: string; attemptId: string }): Promise<string>;
  createSubscription(input: { customerId: string; cardId: string; startDate: string | null; attemptId: string }): Promise<string>;
  findSubscription(customerId: string): Promise<SubscriptionSnapshot | null>;
  getInvoice(id: string): Promise<InvoiceSnapshot>;
  setSubscriptionCard(subscriptionId: string, cardId: string): Promise<void>;
  cancelSubscription(subscriptionId: string): Promise<void>;
}

/** The bank said no. Nothing was charged. */
export class CardDeclinedError extends AppError {
  constructor(message = "Your card was declined. Please try another card.") {
    super(402, message, "card_declined");
  }
}

const DECLINES: Record<string, string> = {
  CVV_FAILURE: "The security code doesn't match. Please check it and try again.",
  ADDRESS_VERIFICATION_FAILURE: "The ZIP code doesn't match the card. Please check it and try again.",
  INVALID_EXPIRATION: "The expiration date isn't right. Please check it and try again.",
  CARD_EXPIRED: "That card has expired. Please try another card.",
  EXPIRATION_FAILURE: "The expiration date isn't right. Please check it and try again.",
  INSUFFICIENT_FUNDS: "The card has insufficient funds. Please try another card.",
};

async function cardErrors<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SquareError) {
      const problem = error.errors.find((e) => e.category === "PAYMENT_METHOD_ERROR");
      if (problem) throw new CardDeclinedError(DECLINES[problem.code ?? ""]);
    }
    throw error;
  }
}

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Square did not return ${what}`);
  return value;
}

/**
 * Sandbox only. The base URL is fixed here rather than read from a setting, so
 * live payments cannot be switched on by an environment variable. Changing it
 * is part of the production launch.
 */
export function createSquareGateway(overrides: { fetch?: typeof fetch } = {}): SquareGateway {
  const baseUrl = SquareEnvironment.Sandbox;
  const platform = () => new SquareClient({ token: config.square.accessToken, environment: baseUrl, timeoutInSeconds: 20, maxRetries: 2, ...overrides });

  return {
    async createCustomer({ tenantId, email, name, businessName }) {
      const r = await platform().customers.create({
        idempotencyKey: `customer-${tenantId}`,
        emailAddress: email,
        givenName: name,
        companyName: businessName,
        referenceId: tenantId,
      });
      return must(r.customer?.id, "a customer ID");
    },
    createCard: ({ customerId, sourceId, attemptId }) =>
      cardErrors(async () => {
        const r = await platform().cards.create({ idempotencyKey: `card-${attemptId}`, sourceId, card: { customerId } });
        return must(r.card?.id, "a card ID");
      }),
    createSubscription: ({ customerId, cardId, startDate, attemptId }) =>
      cardErrors(async () => {
        const r = await platform().subscriptions.create({
          idempotencyKey: `sub-${attemptId}`,
          locationId: config.square.locationId,
          planVariationId: config.square.planVariationId,
          customerId,
          cardId,
          ...(startDate ? { startDate } : {}),
        });
        return must(r.subscription?.id, "a subscription ID");
      }),
    async findSubscription(customerId) {
      const r = await platform().subscriptions.search({ query: { filter: { customerIds: [customerId] } } });
      const ended = (s?: string) => s === "CANCELED" || s === "COMPLETED";
      const [best] = (r.subscriptions ?? [])
        .filter((s) => s.customerId === customerId)
        .sort((a, b) => Number(ended(a.status)) - Number(ended(b.status)) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      if (!best) return null;
      return {
        id: must(best.id, "a subscription ID"),
        status: must(best.status, "a subscription status"),
        startDate: best.startDate ?? null,
        canceledDate: best.canceledDate ?? null,
        chargedThroughDate: best.chargedThroughDate ?? null,
        latestInvoiceId: best.invoiceIds?.[0] ?? null,
      };
    },
    async getInvoice(id) {
      const { invoice } = await platform().invoices.get({ invoiceId: id });
      return {
        status: must(invoice?.status, "an invoice status"),
        dueDate: invoice?.paymentRequests?.[0]?.dueDate ?? null,
        publicUrl: invoice?.publicUrl ?? null,
      };
    },
    async setSubscriptionCard(subscriptionId, cardId) {
      await platform().subscriptions.update({ subscriptionId, subscription: { cardId } });
    },
    async cancelSubscription(subscriptionId) {
      await platform().subscriptions.cancel({ subscriptionId });
    },
  };
}
