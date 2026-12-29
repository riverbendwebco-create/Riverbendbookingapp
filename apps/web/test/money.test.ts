import { createHmac, randomUUID } from "node:crypto";
import { schema, withSystem, type Database } from "@rivbend/db";
import { seed } from "@rivbend/db/seed";
import { freshDatabase } from "@rivbend/db/testing";
import type { BookingInput } from "@rivbend/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteAccount } from "@/lib/server/accounts";
import { cancelSubscription, deriveStatus, loadTenant, subscribe, syncSubscription } from "@/lib/server/billing";
import { book, cancelBooking, sendReminders } from "@/lib/server/bookings";
import { connectSquare, disconnectSquare, loadAppointment, payForBooking, refreshAllSellers } from "@/lib/server/payments";
import { createSquareGateway } from "@/lib/server/square";
import { receiveSquareWebhook } from "@/lib/server/webhook";
import { fakeServices } from "./fakes";

const { appointments, services: servicesTable, staffMembers, tenants, users } = schema;
const NOW = new Date("2027-01-11T12:00:00Z"); // Monday
let db: Database;
let pool: Awaited<ReturnType<typeof freshDatabase>>["pool"] | undefined;
let shop: string;
let f: ReturnType<typeof fakeServices>;
let combo: string;
let marcus: string;

beforeEach(async () => {
  if (!pool) ({ db, pool } = await freshDatabase());
  ({ tenantId: shop } = await seed(db, "test-password", NOW));
  f = fakeServices(db, NOW);
  await withSystem(db, async (tx) => {
    await tx.update(tenants).set({ createdAt: NOW }).where(eq(tenants.id, shop));
    await tx.delete(appointments);
    await tx.delete(schema.webhookEvents);
    combo = (await tx.select().from(servicesTable).where(eq(servicesTable.name, "Haircut & Beard Combo")))[0]!.id;
    marcus = (await tx.select().from(staffMembers).where(eq(staffMembers.displayName, "Marcus Bell")))[0]!.id;
  });
});
afterAll(() => pool?.end());

const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.code ?? String(e));
const status = async () => (await loadTenant(f.services, shop)).subscriptionStatus;
const attempt = () => ({ sourceId: "cnon:card", attemptId: randomUUID() });

let tasks: Promise<void>[] = [];
const later = (t: () => Promise<void>) => void tasks.push(t());
const settle = async () => {
  await Promise.all(tasks);
  tasks = [];
};
async function holdBooking(over: Partial<BookingInput> = {}): Promise<string> {
  const bookingId = randomUUID();
  await book(f.services, shop, {
    bookingId, serviceId: combo, staffId: marcus, start: new Date("2027-01-13T15:00:00Z"), customerName: "Cy Young",
    customerEmail: "cy@example.com", customerPhone: "5635550100", notes: null, payment: "deposit", ...over,
  }, null, later);
  return bookingId;
}
function deliver(type: string, object: unknown, options: { id?: string; merchant?: string; key?: string } = {}) {
  const body = JSON.stringify({ event_id: options.id ?? randomUUID(), type, merchant_id: options.merchant ?? "merchant-1", data: { object } });
  const signature = createHmac("sha256", options.key ?? "webhook-key").update(`http://localhost:3000/api/webhooks/square${body}`).digest("base64");
  return receiveSquareWebhook(f.services, body, signature);
}

describe("$25/month subscription", () => {
  it("keeps the rest of the trial free, then follows Square's state", async () => {
    await subscribe(f.services, shop, attempt());
    const [sub] = f.square.subs.values();
    expect(sub).toMatchObject({ status: "PENDING", startDate: "2027-01-25" });
    expect(await status()).toBe("trialing");

    const customer = { subscription: { customer_id: `cust-${shop}` } };
    Object.assign(sub!, { status: "ACTIVE", latestInvoiceId: "inv" });
    f.square.invoices.set("inv", { status: "PAID", dueDate: "2027-01-25", publicUrl: null });
    await deliver("subscription.updated", customer);
    expect(await status()).toBe("active");

    // Next month's card charge fails: online booking pauses until it is paid.
    f.square.invoices.set("inv", { status: "UNPAID", dueDate: "2027-02-25", publicUrl: null });
    await deliver("invoice.scheduled_charge_failed", { invoice: { primary_recipient: { customer_id: `cust-${shop}` } } });
    expect(await status()).toBe("past_due");
    expect(await code(holdBooking())).toBe("booking_paused");
    await deliver("subscription.updated", customer);
    expect(await status()).toBe("past_due");

    f.square.invoices.set("inv", { status: "PAID", dueDate: "2027-02-25", publicUrl: null });
    await deliver("invoice.payment_made", { invoice: { primary_recipient: { customer_id: `cust-${shop}` } } });
    expect(await status()).toBe("active");

    sub!.status = "CANCELED";
    await deliver("subscription.updated", customer);
    expect(await status()).toBe("canceled");
  });

  it("starts one subscription on a double-click, and none on a declined card", async () => {
    f.square.declineNext = true;
    expect(await code(subscribe(f.services, shop, attempt()))).toBe("card_declined");
    expect(f.square.subs.size).toBe(0);
    const results = await Promise.all([code(subscribe(f.services, shop, attempt())), code(subscribe(f.services, shop, attempt()))]);
    expect(results.sort()).toEqual(["already_subscribed", "ok"]);
    expect(f.square.subs.size).toBe(1);
  });

  it("charges right away when the trial is over, and keeps access until the paid period ends", async () => {
    f.clock.now = new Date("2027-03-01T12:00:00Z");
    await subscribe(f.services, shop, attempt());
    expect(await status()).toBe("active");
    await cancelSubscription(f.services, shop);
    expect([...f.square.subs.values()][0]!.canceledDate).not.toBeNull();
    expect(await status()).toBe("active");
  });

  it("treats a deactivated or overdue subscription as past due", () => {
    const sub = { id: "s", status: "ACTIVE" as const, startDate: null, canceledDate: null, chargedThroughDate: null, latestInvoiceId: "i" };
    const unpaid = { status: "UNPAID", dueDate: "2027-01-10", publicUrl: null };
    expect(deriveStatus(sub, unpaid, "active", "2027-01-10", false)).toBe("active");
    expect(deriveStatus(sub, unpaid, "active", "2027-01-11", false)).toBe("past_due");
    expect(deriveStatus({ ...sub, status: "DEACTIVATED" }, null, "active", "2027-01-11", false)).toBe("past_due");
  });
});

describe("customer deposits", () => {
  beforeEach(() => connectSquare(f.services, shop, "code"));

  it("stores Square tokens encrypted and tied to the business", async () => {
    const t = await loadTenant(f.services, shop);
    expect(t.squareAccessTokenEncrypted).toMatch(/^v1\./);
    expect(JSON.stringify(t)).not.toContain("access-0");
  });

  it("charges the business's own account once, then sends one set of messages", async () => {
    const id = await holdBooking();
    const a = attempt();
    await payForBooking(f.services, shop, id, a);
    expect((await payForBooking(f.services, shop, id, a)).newlyConfirmed).toBe(false);
    expect(await loadAppointment(f.services, shop, id)).toMatchObject({ status: "confirmed", depositPaidCents: 1000, priceCents: 5200 });
    expect(f.square.chargedWith).toEqual(["access-0"]);
  });

  it("lets a customer try another card after a decline", async () => {
    const id = await holdBooking();
    f.square.declineNext = true;
    expect(await code(payForBooking(f.services, shop, id, attempt()))).toBe("card_declined");
    expect((await payForBooking(f.services, shop, id, attempt())).newlyConfirmed).toBe(true);
  });

  it("does not charge after the hold runs out", async () => {
    const id = await holdBooking();
    f.clock.now = new Date(NOW.getTime() + 15 * 60_000);
    expect(await code(payForBooking(f.services, shop, id, attempt()))).toBe("hold_expired");
    expect(f.square.payments.size).toBe(0);
  });

  it("confirms from the webhook when the customer's page lost contact", async () => {
    const id = await holdBooking();
    const payment = { id: "pay-x", status: "COMPLETED", reference_id: id, amount_money: { amount: 1000 } };
    await deliver("payment.updated", { payment }, { merchant: "someone-else" });
    expect((await loadAppointment(f.services, shop, id)).status).toBe("pending_payment");
    expect(await deliver("payment.updated", { payment }, { id: "evt" })).toBe("processed");
    expect(await deliver("payment.updated", { payment }, { id: "evt" })).toBe("duplicate");
    expect((await loadAppointment(f.services, shop, id)).status).toBe("confirmed");
    expect(f.emails.filter((e) => e.to === "cy@example.com")).toHaveLength(1);
    // A second payment for the same booking goes straight back.
    await deliver("payment.updated", { payment: { ...payment, id: "pay-y" } });
    expect([...f.square.refunds.values()]).toEqual([{ paymentId: "pay-y", amountCents: 1000 }]);
  });

  it("refunds once on cancel, and leaves the booking alone if Square is down", async () => {
    const id = await holdBooking();
    await payForBooking(f.services, shop, id, attempt());
    f.square.refundsDown = true;
    expect(await code(cancelBooking(f.services, shop, id, "customer", { refund: true }, later))).not.toBe("ok");
    expect((await loadAppointment(f.services, shop, id)).status).toBe("confirmed");
    f.square.refundsDown = false;
    expect(await cancelBooking(f.services, shop, id, "customer", { refund: true }, later)).toEqual({ refundedCents: 1000 });
    expect(await cancelBooking(f.services, shop, id, "customer", { refund: true }, later)).toEqual({ refundedCents: 0 });
    await settle();
    expect(await loadAppointment(f.services, shop, id)).toMatchObject({ status: "canceled", refundedCents: 1000 });
    expect(f.square.refunds.size).toBe(1);
  });

  it("does not refund a customer who cancels too late", async () => {
    const id = await holdBooking();
    await payForBooking(f.services, shop, id, attempt());
    f.clock.now = new Date("2027-01-13T10:00:00Z");
    expect(await code(cancelBooking(f.services, shop, id, "customer", { refund: true }, later))).toBe("not_allowed");
    expect(f.square.refunds.size).toBe(0);
  });

  it("refreshes old tokens before using them, and in the scheduled job", async () => {
    f.clock.now = new Date(NOW.getTime() + 6 * 86_400_000);
    expect(await refreshAllSellers(f.services)).toBe(0);
    f.clock.now = new Date(NOW.getTime() + 8 * 86_400_000);
    expect(await refreshAllSellers(f.services)).toBe(1);
    expect(f.square.refreshes).toBe(1);
  });

  it("forgets the tokens when either side disconnects", async () => {
    await deliver("oauth.authorization.revoked", null);
    expect((await loadTenant(f.services, shop)).squareAccessTokenEncrypted).toBeNull();
    await connectSquare(f.services, shop, "code");
    await disconnectSquare(f.services, shop);
    expect(f.square.revoked).toEqual(["access-0"]);
    expect((await loadTenant(f.services, shop)).squareRefreshTokenEncrypted).toBeNull();
  });
});

describe("webhook security", () => {
  it("rejects a wrong or missing signature and stores nothing", async () => {
    await expect(deliver("payment.updated", {}, { key: "wrong" })).rejects.toMatchObject({ status: 403 });
    await expect(receiveSquareWebhook(f.services, "{}", null)).rejects.toMatchObject({ status: 403 });
    expect(await withSystem(db, (tx) => tx.$count(schema.webhookEvents))).toBe(0);
  });
  it("runs again if handling failed the first time", async () => {
    await subscribe(f.services, shop, attempt());
    const find = f.services.square.findSubscription;
    f.services.square.findSubscription = () => Promise.reject(new Error("down"));
    const event = { subscription: { customer_id: `cust-${shop}` } };
    expect(await code(deliver("subscription.updated", event, { id: "retry" }))).not.toBe("ok");
    f.services.square.findSubscription = find;
    expect(await deliver("subscription.updated", event, { id: "retry" })).toBe("processed");
  });
});

describe("messages and account deletion", () => {
  it("emails the customer a calendar file and alerts the shop", async () => {
    await withSystem(db, (tx) => tx.update(users).set({ pushToken: "ExponentPushToken[m]" }).where(eq(users.fullName, "Marcus Bell")));
    await holdBooking({ payment: "none" });
    await settle();
    expect(f.emails.map((e) => e.to).sort()).toEqual(["cy@example.com", "hello@mainstreetbarber.example.com"]);
    expect(f.emails.find((e) => e.ics)!.ics).toContain("DTSTART:20270113T150000Z");
    expect(f.pushes).toEqual([{ tokens: ["ExponentPushToken[m]"], title: "New booking" }]);
  });

  it("sends each reminder once", async () => {
    await holdBooking({ payment: "none" });
    await settle();
    await withSystem(db, (tx) => tx.update(appointments).set({ createdAt: NOW }));
    f.emails.length = 0;
    const at = async (iso: string) => ((f.clock.now = new Date(iso)), sendReminders(f.services));
    expect(await at("2027-01-12T14:00:00Z")).toBe(0);
    expect(await at("2027-01-12T15:00:00Z")).toBe(1);
    expect(await at("2027-01-12T15:10:00Z")).toBe(0);
    expect(await at("2027-01-13T13:05:00Z")).toBe(1);
    expect(await at("2027-01-13T14:00:00Z")).toBe(0);
    expect(f.emails).toHaveLength(2);
  });

  it("deletes an owner's business, ends billing, and refunds upcoming customers", async () => {
    await connectSquare(f.services, shop, "code");
    await subscribe(f.services, shop, attempt());
    const id = await holdBooking();
    await payForBooking(f.services, shop, id, attempt());
    const [owner] = await withSystem(db, (tx) => tx.select().from(users).where(eq(users.role, "owner")));
    await deleteAccount(f.services, owner!);
    expect(f.square.refunds.size).toBe(1);
    expect([...f.square.subs.values()][0]!.canceledDate).not.toBeNull();
    expect(f.square.revoked).toHaveLength(1);
    expect(await withSystem(db, (tx) => tx.$count(tenants, eq(tenants.id, shop)))).toBe(0);
    expect(f.emails.some((e) => e.to === "cy@example.com" && e.subject.startsWith("Canceled"))).toBe(true);
  });

  it("removes a customer's details but keeps the shop's record", async () => {
    const [jordan] = await withSystem(db, (tx) => tx.select().from(users).where(eq(users.role, "customer")));
    const id = await holdBooking({ payment: "none" });
    await withSystem(db, (tx) => tx.update(appointments).set({ customerUserId: jordan!.id }));
    await deleteAccount(f.services, jordan!);
    expect(await loadAppointment(f.services, shop, id)).toMatchObject({ status: "canceled", customerName: "Deleted customer", customerEmail: null });
  });
});

describe("requests sent to Square", () => {
  it("go to the sandbox with the right token, amount and idempotency key", async () => {
    const calls: { url: string; auth: string | null; body: Record<string, unknown> }[] = [];
    const reply = (json: unknown, status = 200) => new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
    let next = () => reply({ payment: { id: "p1", status: "COMPLETED", amount_money: { amount: 1000, currency: "USD" } } });
    const gateway = createSquareGateway({
      fetch: (async (url, init) => {
        calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization"), body: JSON.parse(String(init?.body)) });
        return next();
      }) as typeof fetch,
    });
    const input = { sourceId: "cnon", attemptId: "key-1", amountCents: 1000, locationId: "l", appointmentId: "a1", email: null, note: "n" };
    expect(await gateway.charge("seller-token", input)).toEqual({ id: "p1", status: "COMPLETED", amountCents: 1000 });
    expect(calls[0]).toMatchObject({
      url: "https://connect.squareupsandbox.com/v2/payments",
      auth: "Bearer seller-token",
      body: { source_id: "cnon", idempotency_key: "key-1", amount_money: { amount: 1000, currency: "USD" }, reference_id: "a1", location_id: "l" },
    });
    next = () => reply({ errors: [{ category: "PAYMENT_METHOD_ERROR", code: "CVV_FAILURE" }] }, 402);
    await expect(gateway.charge("seller-token", input)).rejects.toMatchObject({ status: 402, code: "card_declined", message: expect.stringContaining("security code") });
    next = () => reply({ success: true });
    await gateway.revoke("seller-token");
    expect(calls.at(-1)).toMatchObject({ auth: "Client sandbox-secret", body: { access_token: "seller-token" } });
  });
});
