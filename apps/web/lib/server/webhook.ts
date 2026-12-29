import { schema, withSystem } from "@rivbend/db";
import { eq } from "drizzle-orm";
import { WebhooksHelper } from "square";
import { z } from "zod";
import { findTenantByCustomer, loadTenant, syncSubscription } from "./billing";
import { notifyConfirmed } from "./bookings";
import { config } from "./config";
import { AppError } from "./errors";
import { forgetMerchant, noteRefund, settlePayment } from "./payments";
import type { Services } from "./services";

const { appointments, webhookEvents } = schema;

const eventSchema = z.object({
  event_id: z.string().min(1).max(200),
  type: z.string().min(1).max(200),
  merchant_id: z.string().nullish(),
  data: z.object({ object: z.record(z.string(), z.unknown()).nullish() }).nullish(),
});
type SquareEvent = z.infer<typeof eventSchema>;

const paymentSchema = z.object({
  id: z.string(),
  status: z.string(),
  reference_id: z.uuid(),
  amount_money: z.object({ amount: z.number().int() }),
  refunded_money: z.object({ amount: z.number().int() }).nullish(),
});

export const webhookUrl = () => `${config.baseUrl}/api/webhooks/square`;

/** Checks the signature, then handles each event once. Throws so that Square retries. */
export async function receiveSquareWebhook(s: Services, rawBody: string, signature: string | null): Promise<"processed" | "duplicate"> {
  const valid =
    signature !== null &&
    (await WebhooksHelper.verifySignature({
      requestBody: rawBody,
      signatureHeader: signature,
      signatureKey: config.square.webhookSignatureKey,
      notificationUrl: webhookUrl(),
    }));
  if (!valid) throw new AppError(403, "Invalid signature");

  const event = eventSchema.parse(JSON.parse(rawBody));
  await withSystem(s.db, (tx) =>
    tx
      .insert(webhookEvents)
      .values({ provider: "square", eventId: event.event_id, eventType: event.type, payload: event })
      .onConflictDoNothing({ target: webhookEvents.eventId }),
  );
  const [stored] = await withSystem(s.db, (tx) =>
    tx.select({ processedAt: webhookEvents.processedAt }).from(webhookEvents).where(eq(webhookEvents.eventId, event.event_id)),
  );
  if (stored?.processedAt) return "duplicate";

  // Two copies arriving together may both run this. Every step is safe to repeat.
  await handle(s, event);
  await withSystem(s.db, (tx) => tx.update(webhookEvents).set({ processedAt: s.now() }).where(eq(webhookEvents.eventId, event.event_id)));
  return "processed";
}

async function handle(s: Services, event: SquareEvent): Promise<void> {
  const object = event.data?.object ?? {};
  if (event.type.startsWith("subscription.") || event.type.startsWith("invoice.")) {
    const customerId =
      z.object({ customer_id: z.string() }).safeParse(object.subscription).data?.customer_id ??
      z.object({ primary_recipient: z.object({ customer_id: z.string() }) }).safeParse(object.invoice).data?.primary_recipient.customer_id;
    const tenantId = customerId && (await findTenantByCustomer(s, customerId));
    if (tenantId) await syncSubscription(s, tenantId, event.type === "invoice.scheduled_charge_failed");
    return;
  }
  if (event.type === "oauth.authorization.revoked") {
    if (event.merchant_id) await forgetMerchant(s, event.merchant_id);
    return;
  }
  if (event.type === "payment.updated" || event.type === "payment.created") {
    const payment = paymentSchema.safeParse(object.payment).data;
    if (payment?.status === "COMPLETED") await handlePayment(s, event.merchant_id ?? null, payment);
  }
}

/** Finishes a booking whose payment went through after the customer's page lost contact. */
async function handlePayment(s: Services, merchantId: string | null, payment: z.infer<typeof paymentSchema>): Promise<void> {
  const [row] = await withSystem(s.db, (tx) => tx.select().from(appointments).where(eq(appointments.id, payment.reference_id)));
  if (!row) return; // Another sale in the business's Square account.
  const tenant = await loadTenant(s, row.tenantId);
  // A business can put any reference on its own sales. Only its own bookings count.
  if (!merchantId || tenant.squareMerchantId !== merchantId) return;

  const refunded = payment.refunded_money?.amount ?? 0;
  if (row.squarePaymentId === payment.id) {
    if (refunded > 0) await noteRefund(s, row.tenantId, row.id, refunded);
    return;
  }
  if (refunded > 0) return; // An unused payment that has already been returned.
  const result = await settlePayment(s, row.tenantId, row.id, { id: payment.id, amountCents: payment.amount_money.amount });
  if (result.outcome === "confirmed") await notifyConfirmed(s, result.appointment);
}
