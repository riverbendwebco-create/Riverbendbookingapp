import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, formatPhone, localToUtc, serviceInputSchema, slugSchema, toE164, utcToLocal } from "../src";

const TZ = "America/Chicago";

describe("time zones", () => {
  it("uses the winter and summer offsets", () => {
    expect(localToUtc("2027-01-15", "09:00", TZ)?.toISOString()).toBe("2027-01-15T15:00:00.000Z");
    expect(localToUtc("2027-07-15", "09:00", TZ)?.toISOString()).toBe("2027-07-15T14:00:00.000Z");
  });
  it("is right on both sides of a clock change", () => {
    expect(localToUtc("2027-03-14", "01:30", TZ)?.toISOString()).toBe("2027-03-14T07:30:00.000Z");
    expect(localToUtc("2027-03-14", "03:00", TZ)?.toISOString()).toBe("2027-03-14T08:00:00.000Z");
  });
  it("rejects a time that does not exist and picks the first of a repeated one", () => {
    expect(localToUtc("2027-03-14", "02:30", TZ)).toBeNull();
    expect(localToUtc("2027-11-07", "01:30", TZ)?.toISOString()).toBe("2027-11-07T06:30:00.000Z");
  });
  it("round-trips and handles dates", () => {
    expect(utcToLocal(new Date("2027-01-01T05:59:00Z"), TZ)).toEqual({ date: "2026-12-31", time: "23:59" });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayOfWeek("2026-12-29")).toBe(2);
  });
});

describe("input validation", () => {
  it("rejects unsafe slugs", () => {
    expect(slugSchema.safeParse("main-street-barber").success).toBe(true);
    for (const bad of ["Main", "a--b", "-ab", "a/b", "ab"]) expect(slugSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects a deposit above the price", () => {
    const base = { name: "Cut", priceCents: 3000, durationMins: 30 };
    expect(serviceInputSchema.safeParse({ ...base, depositCents: 3000 }).success).toBe(true);
    expect(serviceInputSchema.safeParse({ ...base, depositCents: 3001 }).success).toBe(false);
  });
});

describe("phone numbers", () => {
  it("reads numbers however people type them", () => {
    for (const typed of ["563-555-0142", "(563) 555 0142", "1 563 555 0142", "+15635550142"]) expect(toE164(typed)).toBe("+15635550142");
    expect(toE164("+44 7700 900123")).toBe("+447700900123");
    for (const bad of ["", "555-0142", "0635550142", "563555014299", "+0123456789"]) expect(toE164(bad)).toBeNull();
  });
  it("formats as you type", () => {
    expect(["5", "5635", "5635550142", "+15635550142"].map(formatPhone)).toEqual(["5", "(563) 5", "(563) 555-0142", "(563) 555-0142"]);
  });
});
