import { recordPayment, schema, withSystem, type Appointment } from "@rivbend/db";
import { and, eq, isNotNull, lt, ne, sql } from "drizzle-orm";
import { loadTenant } from "./billing";
import { AppError } from "./errors";
import { decryptSecret, encryptSecret } from "./secrets";
import type { Services } from "./services";
import type { SellerTokens } from "./square";

const { appointments, tenants } = schema;
const DAY = 86_400_000;

async function saveTokens(s: Services, tenantId: string, tokens: SellerTokens, locationId?: string) {
  await withSystem(s.db, (tx) =>
    tx
      .update(tenants)
      .set({
        squareMerchantId: tokens.merchantId,
        squareAccessTokenEncrypted: encryptSecret(tokens.accessToken, `${tenantId}:access`),
        squareRefreshTokenEncrypted: encryptSecret(tokens.refreshToken, `${tenantId}:refresh`),
        squareTokenExpiresAt: tokens.expiresAt,
        ...(locationId ? { squareLocationId: locationId } : {}),
      })
      .where(eq(tenants.id, tenantId)),
  );
}

export async function connectSquare(s: Services, tenantId: string, code: string): Promise<void> {
  const tokens = await s.square.exchangeCode(code);
  await saveTokens(s, tenantId, tokens, await s.square.mainLocationId(tokens.accessToken));
}

const DISCONNECTED = {
  squareMerchantId: null,
  squareLocationId: null,
  squareAccessTokenEncrypted: null,
  squareRefreshTokenEncrypted: null,
  squareTokenExpiresAt: null,
  requireDeposit: false,
};

export async function disconnectSquare(s: Services, tenantId: string): Promise<void> {
  const tenant = await loadTenant(s, tenantId);
  if (!tenant.squareMerchantId || !tenant.squareAccessTokenEncrypted) return;
  const [shared] = await withSystem(s.db, (tx) =>
    tx.select({ id: tenants.id }).from(tenants).where(and(eq(tenants.squareMerchantId, tenant.squareMerchantId!), ne(tenants.id, tenantId))).limit(1),
  );
  // Revoking ends access for the whole Square account, so keep it if another business uses it.
  if (!shared) await s.square.revoke(decryptSecret(tenant.squareAccessTokenEncrypted, `${tenantId}:access`));
  await withSystem(s.db, (tx) => tx.update(tenants).set(DISCONNECTED).where(eq(tenants.id, tenantId)));
}

/** The business removed Rivbend from its Square Dashboard. */
export async function forgetMerchant(s: Services, merchantId: string): Promise<void> {
  await withSystem(s.db, (tx) => tx.update(tenants).set(DISCONNECTED).where(eq(tenants.squareMerchantId, merchantId)));
}

async function refreshSeller(s: Services, tenantId: string, refreshTokenEncrypted: string): Promise<string> {
  const tokens = await s.square.refreshTokens(decryptSecret(refreshTokenEncrypted, `${tenantId}:refresh`));
  await saveTokens(s, tenantId, tokens);
  return tokens.accessToken;
}

async function sellerAccess(s: Services, tenantId: string): Promise<{ accessToken: string; locationId: string }> {
  const t = await loadTenant(s, tenantId);
  if (!t.squareAccessTokenEncrypted || !t.squareRefreshTokenEncrypted || !t.squareLocationId) {
    throw new AppError(409, "This business can't take online payments right now.", "payments_unavailable");
  }
  const stale = !t.squareTokenExpiresAt || t.squareTokenExpiresAt.getTime() < s.now().getTime() + DAY;
  return {
    locationId: t.squareLocationId,
    accessToken: stale
      ? await refreshSeller(s, tenantId, t.squareRefreshTokenEncrypted)
      : decryptSecret(t.squareAccessTokenEncrypted, `${tenantId}:access`),
  };
}

/** Square asks for a refresh at least every 7 days. Tokens last 30, so refresh once under 23 remain. */
export async function refreshAllSellers(s: Services): Promise<number> {
  const rows = await withSystem(s.db, (tx) =>
    tx
      .select({ id: tenants.id, refresh: tenants.squareRefreshTokenEncrypted })
      .from(tenants)
      .where(and(isNotNull(tenants.squareRefreshTokenEncrypted), lt(tenants.squareTokenExpiresAt, new Date(s.now().getTime() + 23 * DAY)))),
  );
  for (const row of rows) {
    await refreshSeller(s, row.id, row.refresh!).catch((e) => console.error(`Square token refresh failed for ${row.id}:`, e));
  }
  return rows.length;
}

export async function loadAppointment(s: Services, tenantId: string, id: string): Promise<Appointment> {
  const [row] = await withSystem(s.db, (tx) =>
    tx.select().from(appointments).where(and(eq(appointments.id, id), eq(appointments.tenantId, tenantId))),
  );
  if (!row) throw new AppError(404, "Booking not found.");
  return row;
}

/**
 * Charges the customer for a held booking, straight into the business's Square
 * account. `attemptId` is Square's idempotency key: the page keeps it when the
 * result is unknown and makes a new one after a decline.
 */
export async function payForBooking(
  s: Services,
  tenantId: string,
  appointmentId: string,
  input: { sourceId: string; attemptId: string },
): Promise<{ appointment: Appointment; newlyConfirmed: boolean }> {
  const row = await loadAppointment(s, tenantId, appointmentId);
  if (row.status === "confirmed") return { appointment: row, newlyConfirmed: false };
  if (row.status !== "pending_payment" || !row.holdExpiresAt || row.holdExpiresAt <= s.now()) {
    throw new AppError(410, "The time to pay ran out, so the slot was released. You have not been charged. Please book again.", "hold_expired");
  }
  const seller = await sellerAccess(s, tenantId);
  const payment = await s.square.charge(seller.accessToken, {
    ...input,
    amountCents: row.amountDueCents,
    locationId: seller.locationId,
    appointmentId,
    email: row.customerEmail,
    note: `Rivbend booking for ${row.customerName}`,
  });
  if (payment.status !== "COMPLETED") {
    throw new AppError(502, "Your payment is still processing. We'll email you when it's confirmed.", "payment_processing");
  }
  const result = await settlePayment(s, tenantId, appointmentId, payment);
  if (result.outcome === "refunded") {
    throw new AppError(409, "That time was taken while you were paying. Your payment has been refunded.", "refunded");
  }
  return { appointment: result.appointment, newlyConfirmed: result.outcome === "confirmed" };
}

/** Matches a completed payment to its booking, or returns the money. */
export async function settlePayment(s: Services, tenantId: string, appointmentId: string, payment: { id: string; amountCents: number }) {
  const { outcome, appointment } = await recordPayment(s.db, tenantId, appointmentId, payment);
  if (outcome !== "refund") return { outcome, appointment } as const;
  const seller = await sellerAccess(s, tenantId);
  await s.square.refund(seller.accessToken, {
    paymentId: payment.id,
    amountCents: payment.amountCents,
    key: `unused-${payment.id}`.slice(0, 45),
    reason: "Booking was not completed",
  });
  return { outcome: "refunded", appointment } as const;
}

/** Returns whatever the customer paid online. Safe to repeat. */
export async function refundBooking(s: Services, row: Appointment, reason: string): Promise<number> {
  const amount = row.depositPaidCents - row.refundedCents;
  if (!row.squarePaymentId || amount <= 0) return 0;
  const seller = await sellerAccess(s, row.tenantId);
  await s.square.refund(seller.accessToken, { paymentId: row.squarePaymentId, amountCents: amount, key: `cancel-${row.id}`, reason });
  await noteRefund(s, row.tenantId, row.id, row.depositPaidCents);
  return amount;
}

/** Records the total refunded so far. Never goes down, so old events are harmless. */
export async function noteRefund(s: Services, tenantId: string, appointmentId: string, totalCents: number): Promise<void> {
  await withSystem(s.db, (tx) =>
    tx
      .update(appointments)
      .set({ refundedCents: sql`LEAST(${appointments.depositPaidCents}, GREATEST(${appointments.refundedCents}, ${totalCents}))` })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.tenantId, tenantId))),
  );
}
