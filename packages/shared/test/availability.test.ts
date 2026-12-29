import { describe, expect, it } from "vitest";
import { amountDue, getSlots, isBookingOpen, slugify, type Interval, type SlotQuery, type StaffAvailability } from "../src";

const TZ = "America/Chicago";
const TUESDAY = "2027-01-12"; // UTC-6
const at = (time: string, date = TUESDAY) => new Date(`${date}T${time}:00-06:00`);
const span = (from: string, to: string): Interval => ({ start: at(from), end: at(to) });
const shift = (startTime: string, endTime: string, dayOfWeek = 2, isWorking = true) => ({ dayOfWeek, startTime, endTime, isWorking });

const person = (over: Partial<StaffAvailability> = {}): StaffAvailability => ({
  id: "a", durationMins: 30, bufferAfterMins: 0, shifts: [shift("09:00", "11:00")], busy: [], timeOff: [], ...over,
});
const times = (staff: StaffAvailability[], over: Partial<SlotQuery> = {}) =>
  getSlots({ timeZone: TZ, date: TUESDAY, now: at("00:00", "2027-01-11"), leadTimeMins: 0, staff, ...over }).map((s) => s.time);

describe("getSlots", () => {
  it("offers every 15 minutes and stops when the service no longer fits", () => {
    expect(times([person()])).toEqual(["09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30"]);
    expect(times([person({ durationMins: 120 })])).toEqual(["09:00"]);
    expect(times([person({ durationMins: 121 })])).toEqual([]);
  });
  it("keeps to the clock grid when a shift starts at an odd time", () => {
    expect(times([person({ shifts: [shift("09:10", "10:00")] })])).toEqual(["09:15", "09:30"]);
  });
  it("skips days off and other days", () => {
    expect(times([person({ shifts: [shift("09:00", "11:00", 2, false), shift("09:00", "11:00", 3)] })])).toEqual([]);
  });
  it("does not book across a lunch break, but joins back-to-back shifts", () => {
    expect(times([person({ durationMins: 60, shifts: [shift("09:00", "10:00"), shift("10:30", "11:30")] })])).toEqual(["09:00", "10:30"]);
    expect(times([person({ durationMins: 90, shifts: [shift("09:00", "10:00"), shift("10:00", "11:00")] })])).toEqual(["09:00", "09:15", "09:30"]);
  });
  it("works around bookings, and touching ends do not clash", () => {
    expect(times([person({ busy: [span("09:30", "10:00")] })])).toEqual(["09:00", "10:00", "10:15", "10:30"]);
  });
  it("applies the new booking's buffer before the next booking, but not at closing", () => {
    expect(times([person({ bufferAfterMins: 15, busy: [span("10:00", "10:30")] })])).toEqual(["09:00", "09:15", "10:30"]);
  });
  it("respects time off, and a buffer may run into it", () => {
    expect(times([person({ bufferAfterMins: 15, timeOff: [span("10:00", "12:00")] })])).toEqual(["09:00", "09:15", "09:30"]);
  });
  it("respects lead time exactly at the boundary", () => {
    expect(times([person()], { now: at("09:00"), leadTimeMins: 60 })).toEqual(["10:00", "10:15", "10:30"]);
    expect(times([person()], { now: new Date(at("09:00").getTime() + 1), leadTimeMins: 60 })).toEqual(["10:15", "10:30"]);
  });
  it("merges staff for first available, using each person's own duration", () => {
    const slots = getSlots({
      timeZone: TZ, date: TUESDAY, now: at("00:00"), leadTimeMins: 0,
      staff: [person({ shifts: [shift("09:00", "09:45")] }), person({ id: "b", durationMins: 45, shifts: [shift("09:00", "09:45")] })],
    });
    expect(slots.map((s) => [s.time, s.staffIds])).toEqual([["09:00", ["a", "b"]], ["09:15", ["a"]]]);
  });
  it("skips the missing hour in spring and does not repeat the extra hour in fall", () => {
    const night = [person({ shifts: [shift("01:00", "04:00", 0)] })];
    const early = { now: new Date("2027-01-01T00:00:00Z") };
    expect(times(night, { ...early, date: "2027-03-14" })).toEqual(["01:00", "01:15", "01:30", "01:45", "03:00", "03:15", "03:30"]);
    const fall = times(night, { ...early, date: "2027-11-07" });
    expect(new Set(fall).size).toBe(fall.length);
  });
});

describe("policy", () => {
  const now = new Date("2027-01-15T00:00:00Z");
  const tenant = { subscriptionStatus: "trialing" as const, squareSubscriptionId: null, createdAt: new Date("2027-01-10T00:00:00Z") };
  it("closes booking when a card-free trial runs out or billing fails", () => {
    expect(isBookingOpen(tenant, 14, now)).toBe(true);
    expect(isBookingOpen(tenant, 5, now)).toBe(false);
    expect(isBookingOpen({ ...tenant, squareSubscriptionId: "s" }, 5, now)).toBe(true);
    expect(isBookingOpen({ ...tenant, subscriptionStatus: "past_due" }, 14, now)).toBe(false);
    expect(isBookingOpen({ ...tenant, subscriptionStatus: "canceled" }, 14, now)).toBe(false);
  });
  it("works out what to charge", () => {
    const price = { priceCents: 2000, depositCents: 2500 };
    const shop = { requireDeposit: true, canTakePayments: true };
    expect(amountDue("deposit", price, shop)).toBe(2000);
    expect(amountDue("full", price, shop)).toBe(2000);
    expect(() => amountDue("none", price, shop)).toThrow();
    expect(amountDue("none", { priceCents: 2000, depositCents: null }, shop)).toBe(0);
    expect(amountDue("full", price, { ...shop, canTakePayments: false })).toBe(0);
  });
  it("makes slugs", () => {
    expect(slugify("  Zoë's Hair & Co. ")).toBe("zoes-hair-co");
  });
});
