import { randomUUID } from "node:crypto";
import type { BookingInput } from "@rivbend/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertCustomerCanCancel,
  createBooking,
  createOwnerBooking,
  getAvailability,
  recordPayment,
  setBookingStatus,
} from "../src/booking";
import { withSystem, withTenant, type Database } from "../src/client";
import { appointments, services, staffMembers, staffSchedules, staffServices, tenants, users } from "../src/schema";
import { freshDatabase } from "./setup";

let db: Database;
let pool: Awaited<ReturnType<typeof freshDatabase>>["pool"];
let shop: string;
let ann: string;
let bo: string;
let cut: string;

const NOW = new Date("2027-01-11T12:00:00Z");
const TUESDAY = "2027-01-12";
const at = (time: string) => new Date(`${TUESDAY}T${time}:00-06:00`);
const options = { trialDays: 14, now: NOW };

beforeAll(async () => {
  ({ db, pool } = await freshDatabase());
  await withSystem(db, async (tx) => {
    const [owner] = await tx.insert(users).values({ email: "o@example.com", fullName: "O", role: "owner" }).returning();
    const [t] = await tx.insert(tenants).values({ ownerUserId: owner!.id, businessName: "Shop", slug: "shop", category: "salon", createdAt: NOW }).returning();
    shop = t!.id;
    const people = await tx.insert(staffMembers).values([
      { tenantId: shop, displayName: "Ann", sortOrder: 0 },
      { tenantId: shop, displayName: "Bo", sortOrder: 1 },
    ]).returning();
    [ann, bo] = people.map((p) => p.id) as [string, string];
    const [s] = await tx.insert(services).values({ tenantId: shop, name: "Cut", priceCents: 3000, depositCents: 1000, durationMins: 30, bufferAfterMins: 10 }).returning();
    cut = s!.id;
    await tx.insert(staffSchedules).values(people.map((p) => ({ tenantId: shop, staffId: p.id, dayOfWeek: 2, startTime: "09:00", endTime: "12:00" })));
    await tx.insert(staffServices).values([
      { tenantId: shop, staffId: ann, serviceId: cut, customPriceCents: 3500 },
      { tenantId: shop, staffId: bo, serviceId: cut },
    ]);
  });
});
afterAll(() => pool?.end());

const setShop = (values: Partial<typeof tenants.$inferInsert>) =>
  withSystem(db, (tx) => tx.update(tenants).set(values).where(eq(tenants.id, shop)));

beforeEach(async () => {
  await withSystem(db, (tx) => tx.delete(appointments));
  await setShop({
    subscriptionStatus: "active", requireDeposit: false, squareMerchantId: "m", squareLocationId: "l", squareAccessTokenEncrypted: "x",
  });
});

const input = (over: Partial<BookingInput> = {}): BookingInput => ({
  bookingId: randomUUID(), serviceId: cut, staffId: ann, start: at("09:00"), customerName: "Cy", customerEmail: "cy@example.com",
  customerPhone: "5635550100", notes: null, payment: "none", ...over,
});
const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.code ?? String(e));

describe("createBooking", () => {
  it("uses the person's own price and removes the slot from availability", async () => {
    const row = await createBooking(db, shop, input(), options);
    expect(row).toMatchObject({ status: "confirmed", priceCents: 3500, amountDueCents: 0, blockedUntil: at("09:40") });
    const { days } = await getAvailability(db, shop, { serviceId: cut, staffId: ann, from: TUESDAY, days: 1 }, options);
    expect(days[0]!.slots.map((s) => s.time).slice(0, 2)).toEqual(["09:45", "10:00"]);
  });

  it("gives a slot to exactly one of 20 simultaneous customers, and tells the rest it is taken", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => code(createBooking(db, shop, input(), options))));
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "slot_taken")).toHaveLength(19);
  });

  it("fills both people when 10 customers ask for first available at once", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => createBooking(db, shop, input({ staffId: null }), options).then((r) => r.staffId, (e) => e.code)),
    );
    expect(results.filter((r) => r !== "slot_taken").sort()).toEqual([ann, bo].sort());
  });

  it("shares first-available work with whoever has fewer bookings", async () => {
    await createBooking(db, shop, input({ start: at("11:00") }), options);
    expect((await createBooking(db, shop, input({ staffId: null }), options)).staffId).toBe(bo);
  });

  it("books once when the same request is sent twice", async () => {
    const same = input();
    const [a, b] = await Promise.all([createBooking(db, shop, same, options), createBooking(db, shop, same, options)]);
    expect(a.id).toBe(b.id);
    expect(await code(createBooking(db, shop, { ...same, start: at("10:00") }, options))).toBe("slot_taken");
  });

  it("refuses times that are off the grid, outside hours, too soon or too far ahead", async () => {
    for (const start of [at("09:05"), at("08:00"), at("11:45"), new Date("2027-01-05T15:00:00Z")]) {
      expect(await code(createBooking(db, shop, input({ start }), options))).toBe("slot_taken");
    }
    expect(await code(createBooking(db, shop, input(), { ...options, now: at("08:30") }))).toBe("slot_taken");
    expect(await code(createBooking(db, shop, input({ start: new Date("2028-01-11T15:00:00Z") }), options))).toBe("not_bookable");
  });

  it("stops when the subscription is past due, canceled, or the trial has run out", async () => {
    for (const subscriptionStatus of ["past_due", "canceled"] as const) {
      await setShop({ subscriptionStatus });
      expect(await code(createBooking(db, shop, input(), options))).toBe("booking_paused");
      const { days } = await getAvailability(db, shop, { serviceId: cut, staffId: null, from: TUESDAY, days: 1 }, options);
      expect(days[0]!.slots).toEqual([]);
    }
    await setShop({ subscriptionStatus: "trialing" });
    expect(await code(createBooking(db, shop, input(), { trialDays: 0, now: NOW }))).toBe("booking_paused");
  });

  it("cannot be used to book another business's service", async () => {
    expect(await code(createBooking(db, randomUUID(), input(), options))).toBe("not_found");
  });
});

describe("online payment holds", () => {
  const paid = (over: Partial<BookingInput> = {}) => createBooking(db, shop, input({ payment: "deposit", ...over }), options);

  it("holds the slot, then confirms once when paid", async () => {
    const row = await paid();
    expect(row).toMatchObject({ status: "pending_payment", amountDueCents: 1000 });
    expect(await code(createBooking(db, shop, input(), options))).toBe("slot_taken");
    const pay = { id: "pay1", amountCents: 1000 };
    const outcomes = await Promise.all([recordPayment(db, shop, row.id, pay), recordPayment(db, shop, row.id, pay)]);
    expect(outcomes.map((o) => o.outcome).sort()).toEqual(["already_recorded", "confirmed"]);
    expect((await recordPayment(db, shop, row.id, { id: "pay2", amountCents: 1000 })).outcome).toBe("refund");
  });

  it("frees an unpaid slot after 15 minutes, and refunds a payment that arrives too late", async () => {
    const row = await paid();
    const later = { trialDays: 14, now: new Date(NOW.getTime() + 16 * 60_000) };
    expect(await code(createBooking(db, shop, input(), later))).toBe("ok");
    expect((await recordPayment(db, shop, row.id, { id: "late", amountCents: 1000 })).outcome).toBe("refund");
  });

  it("requires a deposit when the business does, unless Square is not connected", async () => {
    await setShop({ requireDeposit: true });
    expect(await code(createBooking(db, shop, input(), options))).toBe("deposit_required");
    expect(await createBooking(db, shop, input({ payment: "full" }), options)).toMatchObject({ amountDueCents: 3500 });
    await setShop({ squareAccessTokenEncrypted: null });
    expect(await createBooking(db, shop, input({ start: at("10:00") }), options)).toMatchObject({ status: "confirmed" });
  });
});

describe("owner changes", () => {
  it("lets the owner book outside hours but never double-book", async () => {
    const early = { ...input({ start: at("07:00") }), staffId: ann, customerEmail: null, customerPhone: null };
    expect((await createOwnerBooking(db, shop, early, NOW)).status).toBe("confirmed");
    expect(await code(createOwnerBooking(db, shop, { ...early, bookingId: randomUUID(), start: at("07:15") }, NOW))).toBe("slot_taken");
  });

  it("allows only sensible status changes", async () => {
    const row = await createBooking(db, shop, input(), options);
    expect((await setBookingStatus(db, shop, row.id, "canceled")).changed).toBe(true);
    expect((await setBookingStatus(db, shop, row.id, "canceled")).changed).toBe(false);
    expect(await code(setBookingStatus(db, shop, row.id, "confirmed"))).toBe("not_allowed");
  });

  it("will not bring back a no-show whose time was given away", async () => {
    const row = await createBooking(db, shop, input(), options);
    await setBookingStatus(db, shop, row.id, "no_show");
    await createBooking(db, shop, input(), options);
    expect(await code(setBookingStatus(db, shop, row.id, "completed"))).toBe("slot_taken");
  });

  it("holds customers to the cancellation window", async () => {
    const row = await createBooking(db, shop, input(), options);
    const [tenant] = await withTenant(db, shop, (tx) => tx.select().from(tenants));
    expect(() => assertCustomerCanCancel(row, tenant!, new Date(at("09:00").getTime() - 24 * 3_600_000))).not.toThrow();
    expect(() => assertCustomerCanCancel(row, tenant!, new Date(at("09:00").getTime() - 23 * 3_600_000))).toThrow(/24 hours/);
  });
});
