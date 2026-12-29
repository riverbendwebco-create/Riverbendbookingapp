import { schema, withSystem } from "@rivbend/db";
import { eq } from "drizzle-orm";
import { WebhooksHelper } from "square";
import { z } from "zod";
import { findTenantByCustomer, syncSubscription } from "./billing";
import { config } from "./config";
import { AppError } from "./errors";
import type { Services } from "./services";

const { webhookEvents } = schema;

const eventSchema = z.object({
  event_id: z.string().min(1).max(200),
  type: z.string().min(1).max(200),
  data: z.object({ object: z.record(z.string(), z.unknown()).nullish() }).nullish(),
});
type SquareEvent = z.infer<typeof eventSchema>;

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
  }
}
