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
export interface SellerTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  merchantId: string;
}
export interface PaymentSnapshot {
  id: string;
  status: string;
  amountCents: number;
}

/** Everything Rivbend asks of Square. Tests swap in a fake. */
export interface SquareGateway {
  // Rivbend's own account: the $25/month subscriptions.
  createCustomer(input: { tenantId: string; email: string; name: string; businessName: string }): Promise<string>;
  createCard(input: { customerId: string; sourceId: string; attemptId: string }): Promise<string>;
  createSubscription(input: { customerId: string; cardId: string; startDate: string | null; attemptId: string }): Promise<string>;
  findSubscription(customerId: string): Promise<SubscriptionSnapshot | null>;
  getInvoice(id: string): Promise<InvoiceSnapshot>;
  setSubscriptionCard(subscriptionId: string, cardId: string): Promise<void>;
  cancelSubscription(subscriptionId: string): Promise<void>;
  // Businesses' own accounts, through OAuth.
  authorizeUrl(state: string): string;
  exchangeCode(code: string): Promise<SellerTokens>;
  refreshTokens(refreshToken: string): Promise<SellerTokens>;
  revoke(accessToken: string): Promise<void>;
  mainLocationId(accessToken: string): Promise<string>;
  charge(
    accessToken: string,
    input: { sourceId: string; attemptId: string; amountCents: number; locationId: string; appointmentId: string; email: string | null; note: string },
  ): Promise<PaymentSnapshot>;
  refund(accessToken: string, input: { paymentId: string; amountCents: number; key: string; reason: string }): Promise<void>;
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

export const OAUTH_SCOPES = ["MERCHANT_PROFILE_READ", "PAYMENTS_READ", "PAYMENTS_WRITE"];

/**
 * Sandbox only. The base URL is fixed here rather than read from a setting, so
 * live payments cannot be switched on by an environment variable. Changing it
 * is part of the production launch.
 */
export function createSquareGateway(overrides: { fetch?: typeof fetch } = {}): SquareGateway {
  const baseUrl = SquareEnvironment.Sandbox;
  const client = (token?: string) =>
    new SquareClient({ token: token ?? "", environment: baseUrl, timeoutInSeconds: 20, maxRetries: 2, ...overrides });
  const platform = () => client(config.square.accessToken);

  const tokens = async (grant: { grantType: string; code?: string; refreshToken?: string }): Promise<SellerTokens> => {
    const r = await client().oAuth.obtainToken({
      clientId: config.square.applicationId,
      clientSecret: config.square.applicationSecret,
      ...grant,
      ...(grant.code ? { redirectUri: `${config.baseUrl}/api/square/oauth/callback` } : {}),
    });
    return {
      accessToken: must(r.accessToken, "an access token"),
      refreshToken: must(r.refreshToken ?? grant.refreshToken, "a refresh token"),
      expiresAt: new Date(must(r.expiresAt, "a token expiry")),
      merchantId: must(r.merchantId, "a merchant ID"),
    };
  };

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
    authorizeUrl(state) {
      const url = new URL("/oauth2/authorize", baseUrl);
      url.searchParams.set("client_id", config.square.applicationId);
      url.searchParams.set("scope", OAUTH_SCOPES.join(" "));
      url.searchParams.set("state", state);
      url.searchParams.set("redirect_uri", `${config.baseUrl}/api/square/oauth/callback`);
      return url.href;
    },
    exchangeCode: (code) => tokens({ grantType: "authorization_code", code }),
    refreshTokens: (refreshToken) => tokens({ grantType: "refresh_token", refreshToken }),
    async revoke(accessToken) {
      await client().oAuth.revokeToken(
        { clientId: config.square.applicationId, accessToken },
        { headers: { Authorization: `Client ${config.square.applicationSecret}` } },
      );
    },
    async mainLocationId(accessToken) {
      const r = await client(accessToken).locations.get({ locationId: "main" });
      return must(r.location?.id, "a location ID");
    },
    charge: (accessToken, input) =>
      cardErrors(async () => {
        const { payment } = await client(accessToken).payments.create({
          sourceId: input.sourceId,
          idempotencyKey: input.attemptId,
          amountMoney: { amount: BigInt(input.amountCents), currency: "USD" },
          locationId: input.locationId,
          referenceId: input.appointmentId,
          note: input.note.slice(0, 500),
          ...(input.email ? { buyerEmailAddress: input.email } : {}),
        });
        return {
          id: must(payment?.id, "a payment ID"),
          status: must(payment?.status, "a payment status"),
          amountCents: Number(must(payment?.amountMoney?.amount, "a payment amount")),
        };
      }),
    async refund(accessToken, { paymentId, amountCents, key, reason }) {
      await client(accessToken).refunds.refundPayment({
        idempotencyKey: key,
        paymentId,
        amountMoney: { amount: BigInt(amountCents), currency: "USD" },
        reason,
      });
    },
  };
}
