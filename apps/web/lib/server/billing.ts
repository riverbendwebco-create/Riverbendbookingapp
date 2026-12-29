import { schema, withSystem } from "@rivbend/db";
import { trialEndsAt, utcToLocal, type SubscriptionStatus } from "@rivbend/shared";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { workEmail } from "./accounts";
import { AppError } from "./errors";
import type { Services } from "./services";
import type { InvoiceSnapshot, SubscriptionSnapshot } from "./square";

const { tenants, users } = schema;
type Tenant = typeof tenants.$inferSelect;

/** Rivbend's own Square location, which decides what "today" means for billing. */
const BILLING_TZ = "America/Chicago";

export async function loadTenant(s: Services, tenantId: string): Promise<Tenant> {
  const [tenant] = await withSystem(s.db, (tx) => tx.select().from(tenants).where(eq(tenants.id, tenantId)));
  if (!tenant) throw new AppError(404, "Business not found.");
  return tenant;
}

/**
 * Square keeps a subscription ACTIVE when a card fails and leaves the invoice
 * unpaid, so both are needed to know whether the business is paid up.
 */
export function deriveStatus(
  sub: SubscriptionSnapshot,
  invoice: InvoiceSnapshot | null,
  current: SubscriptionStatus,
  today: string,
  chargeFailed: boolean,
): SubscriptionStatus {
  if (sub.status === "PENDING") return "trialing";
  if (sub.status === "CANCELED" || sub.status === "COMPLETED") return "canceled";
  if (sub.status !== "ACTIVE") return "past_due";
  if (!invoice || !["UNPAID", "PARTIALLY_PAID", "FAILED"].includes(invoice.status)) return "active";
  const overdue = invoice.dueDate !== null && invoice.dueDate < today;
  // Once past due, stay that way until the invoice is actually paid.
  return chargeFailed || overdue || invoice.status === "FAILED" || current === "past_due" ? "past_due" : "active";
}

/**
 * Copies the subscription's state from Square. Webhooks only trigger this and
 * are never trusted for the state itself, so late or out-of-order events are harmless.
 */
export async function syncSubscription(s: Services, tenantId: string, chargeFailed = false) {
  const tenant = await loadTenant(s, tenantId);
  if (!tenant.squareCustomerId) return { status: tenant.subscriptionStatus, subscription: null, invoice: null };
  const subscription = await s.square.findSubscription(tenant.squareCustomerId);
  if (!subscription) return { status: tenant.subscriptionStatus, subscription: null, invoice: null };
  const invoice = subscription.latestInvoiceId ? await s.square.getInvoice(subscription.latestInvoiceId) : null;
  const today = utcToLocal(s.now(), BILLING_TZ).date;
  const status = deriveStatus(subscription, invoice, tenant.subscriptionStatus, today, chargeFailed);
  await withSystem(s.db, (tx) =>
    tx.update(tenants).set({ subscriptionStatus: status, squareSubscriptionId: subscription.id }).where(eq(tenants.id, tenantId)),
  );
  return { status, subscription, invoice };
}

/** Saves the card and starts the $25/month plan. Any trial days left stay free. */
export async function subscribe(s: Services, tenantId: string, input: { sourceId: string; attemptId: string }) {
  const customerId = await ensureCustomer(s, tenantId);
  await withSystem(s.db, async (tx) => {
    // Holds the row so a double-click cannot start two subscriptions. This lock
    // mode does not block customers from booking in the meantime.
    const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for("no key update");
    const existing = await s.square.findSubscription(customerId);
    if (existing && !["CANCELED", "COMPLETED"].includes(existing.status)) {
      throw new AppError(409, "This business already has a subscription.", "already_subscribed");
    }
    const cardId = await s.square.createCard({ customerId, ...input });
    const trialEnd = trialEndsAt(tenant!.createdAt, s.trialDays);
    const id = await s.square.createSubscription({
      customerId,
      cardId,
      attemptId: input.attemptId,
      startDate: trialEnd > s.now() ? utcToLocal(trialEnd, BILLING_TZ).date : null,
    });
    await tx.update(tenants).set({ squareSubscriptionId: id }).where(eq(tenants.id, tenantId));
  });
  return syncSubscription(s, tenantId);
}

/** Saved on its own first, so webhooks can find the business from here on. */
async function ensureCustomer(s: Services, tenantId: string): Promise<string> {
  const tenant = await loadTenant(s, tenantId);
  if (tenant.squareCustomerId) return tenant.squareCustomerId;
  const [owner] = await withSystem(s.db, (tx) => tx.select().from(users).where(eq(users.id, tenant.ownerUserId)));
  const id = await s.square.createCustomer({
    tenantId,
    email: workEmail(owner!),
    name: owner!.fullName,
    businessName: tenant.businessName,
  });
  await withSystem(s.db, (tx) => tx.update(tenants).set({ squareCustomerId: id }).where(eq(tenants.id, tenantId)));
  return id;
}

export async function replaceCard(s: Services, tenantId: string, input: { sourceId: string; attemptId: string }) {
  const tenant = await loadTenant(s, tenantId);
  if (!tenant.squareCustomerId || !tenant.squareSubscriptionId) throw new AppError(409, "There is no subscription yet.");
  const cardId = await s.square.createCard({ customerId: tenant.squareCustomerId, ...input });
  await s.square.setSubscriptionCard(tenant.squareSubscriptionId, cardId);
  return syncSubscription(s, tenantId);
}

/** Square ends it at the close of the period already paid for. */
export async function cancelSubscription(s: Services, tenantId: string) {
  const { subscription } = await syncSubscription(s, tenantId);
  if (!subscription) throw new AppError(409, "There is no subscription to cancel.");
  if (!subscription.canceledDate && !["CANCELED", "COMPLETED"].includes(subscription.status)) {
    await s.square.cancelSubscription(subscription.id);
  }
  return syncSubscription(s, tenantId);
}

export async function findTenantByCustomer(s: Services, customerId: string): Promise<string | null> {
  const [row] = await withSystem(s.db, (tx) =>
    tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.squareCustomerId, customerId)),
  );
  return row?.id ?? null;
}

/** Daily safety net in case a webhook never arrived. */
export async function syncAllSubscriptions(s: Services): Promise<number> {
  const rows = await withSystem(s.db, (tx) =>
    tx.select({ id: tenants.id }).from(tenants).where(and(isNotNull(tenants.squareCustomerId), sql`${tenants.subscriptionStatus} <> 'canceled'`)),
  );
  for (const { id } of rows) {
    await syncSubscription(s, id).catch((e) => console.error(`Subscription sync failed for ${id}:`, e));
  }
  return rows.length;
}
