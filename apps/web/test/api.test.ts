import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { schema, withSystem, type Database } from "@rivbend/db";
import { seed } from "@rivbend/db/seed";
import { freshDatabase } from "@rivbend/db/testing";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, signUp } from "@/lib/server/accounts";
import { config } from "@/lib/server/config";
import { createBusiness } from "@/lib/server/businesses";
import type { Services } from "@/lib/server/services";
import { sign } from "@/lib/server/signed";
import { fakeServices } from "./fakes";

// The real routes run here; only Next's request plumbing and Square are stand-ins.
const world = vi.hoisted(() => ({ headers: new Headers(), cookies: new Map<string, string>(), s: null as unknown, tasks: [] as Promise<unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => world.headers,
  cookies: async () => ({ get: (k: string) => (world.cookies.has(k) ? { value: world.cookies.get(k) } : undefined), set: (k: string, v: string) => void world.cookies.set(k, v) }),
}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (t: () => Promise<unknown>) => void world.tasks.push(t()) }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: (f: unknown) => f }));
vi.mock("@/lib/server/live", () => ({ live: () => world.s }));
vi.mock("@/lib/server/db", () => ({ getDb: () => (world.s as Services).db }));

type Handler = (r: NextRequest, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
const routes = import.meta.glob<Record<string, Handler>>("../app/api/**/route.ts");
const NOW = new Date("2027-01-11T12:00:00Z");
let db: Database;
let pool: Awaited<ReturnType<typeof freshDatabase>>["pool"];
let shop: string;
let f: ReturnType<typeof fakeServices>;
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};

async function call(method: string, path: string, options: { as?: string; params?: Record<string, string>; body?: unknown; headers?: Record<string, string>; cookie?: string; query?: string } = {}) {
  const headers = new Headers({ "x-forwarded-for": randomUUID(), ...(options.as && { authorization: `Bearer ${tokens[options.as]}` }), ...options.headers });
  world.cookies = new Map(options.cookie ? [["rivbend", options.cookie]] : []);
  if (options.cookie) headers.set("cookie", `rivbend=${options.cookie}`);
  world.headers = headers;
  const module = await routes[`../app/api/${path}/route.ts`]!();
  const url = `http://localhost:3000/api/${path}${options.query ?? ""}`;
  const response = await module[method]!(new NextRequest(url, { method, headers, ...(options.body !== undefined && { body: JSON.stringify(options.body) }) }), { params: Promise.resolve(options.params ?? {}) });
  const text = await response.text();
  return { status: response.status, body: text.startsWith("{") ? JSON.parse(text) : text };
}

beforeAll(async () => {
  ({ db, pool } = await freshDatabase());
  ({ tenantId: shop } = await seed(db, "test-password", NOW));
  const people = await withSystem(db, (tx) => tx.select().from(schema.users));
  for (const [name, start] of [["owner", "marcus"], ["staff", "elena"], ["customer", "jordan"], ["admin", "admin"]] as const) {
    tokens[name] = await createSession(people.find((u) => u.email?.startsWith(start))!);
  }
  const rival = await signUp(db, { fullName: "Rival Owner", email: "rival@example.com", password: "rival-password" });
  tokens.rival = await createSession(rival);
  await createBusiness(db, rival, {
    business: { businessName: "Rival Cuts", slug: "rival-cuts", category: "barbershop", timezone: "America/Chicago", phone: null, email: null, address: null, city: null, state: null, zip: null, logoUrl: null, primaryColor: "#123456", bookingLeadTimeMins: 60, cancellationWindowHours: 24 },
    hours: [{ dayOfWeek: 1, startTime: "09:00", endTime: "17:00", isWorking: true }],
    services: [{ name: "Cut", priceCents: 2000, durationMins: 30 }],
    staff: [{ displayName: "Rival" }],
  } as never);
  await withSystem(db, async (tx) => {
    ids.service = (await tx.select().from(schema.services).where(eq(schema.services.tenantId, shop)))[0]!.id;
    const staff = await tx.select().from(schema.staffMembers).where(eq(schema.staffMembers.tenantId, shop));
    ids.marcus = staff.find((p) => p.displayName === "Marcus Bell")!.id;
    ids.elena = staff.find((p) => p.displayName === "Elena Ruiz")!.id;
    const bookings = await tx.select().from(schema.appointments).where(eq(schema.appointments.status, "confirmed"));
    ids.marcusBooking = bookings.find((a) => a.staffId === ids.marcus)!.id;
    ids.elenaBooking = bookings.find((a) => a.staffId === ids.elena)!.id;
  });
});
beforeEach(() => void (world.s = (f = fakeServices(db, NOW)).services));
afterAll(async () => { await Promise.all(world.tasks); await pool?.end(); });

const PUBLIC = ["health", "jobs", "webhooks/square", "auth/", "public/", "booking/"];

describe("every route", () => {
  it("turns away signed-out callers unless it is meant to be public", async () => {
    let checked = 0;
    for (const [file, load] of Object.entries(routes)) {
      const path = file.slice("../app/api/".length, -"/route.ts".length);
      if (PUBLIC.some((p) => path.startsWith(p))) continue;
      for (const method of Object.keys(await load()).filter((k) => /^[A-Z]+$/.test(k))) {
        expect([path, method, (await call(method, path, { params: { id: randomUUID(), token: "x" }, body: method === "GET" ? undefined : {} })).status]).toEqual([path, method, 401]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
  it("keeps staff and customers out of owner-only routes", async () => {
    const mine = { id: ids.marcus! };
    for (const [method, path] of [["POST", "owner/services"], ["PUT", "owner/services/[id]"], ["PATCH", "owner/business"], ["POST", "owner/staff"], ["PATCH", "owner/staff/[id]"], ["POST", "owner/staff/[id]/invite"], ["POST", "owner/time-off"], ["DELETE", "owner/time-off/[id]"], ["GET", "billing"], ["POST", "billing"], ["PUT", "billing"], ["DELETE", "billing"]] as const) {
      for (const as of ["staff", "customer", "admin"]) expect([path, as, (await call(method, path, { as, params: mine, ...(method !== "GET" && { body: {} }) })).status]).toEqual([path, as, 403]);
    }
  });
});

describe("the sample owner link", () => {
  const key = "test-only-key";
  const open = (k: string) => call("GET", "auth/demo", { query: `?key=${k}` });
  it("refuses a wrong or missing key", async () => {
    for (const k of ["", key]) {
      expect((await open(k)).status).toBe(404);
      expect(world.cookies.size).toBe(0);
    }
  });
});

describe("signing in by phone", () => {
  const ask = (phone: string) => call("POST", "auth/phone", { body: { phone } });
  const enter = (phone: string, code: string) => call("POST", "auth/phone/verify", { body: { phone, code }, headers: { "x-rivbend-client": "mobile" } });
  const other = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

  it("lets a customer in, however they type the number, and books under it", async () => {
    const { testCode } = (await ask("563-555-0199")).body;
    const first = await enter("(563) 555-0199", testCode);
    expect(first).toMatchObject({ status: 200, body: { email: null, membership: null, token: expect.any(String) } });
    expect((await enter("5635550199", testCode)).status).toBe(401); // Works once.
    tokens.phone = first.body.token;
    const slots = await call("GET", "public/businesses/[slug]/slots", { params: { slug: "main-street-barber" }, query: `?serviceId=${ids.service}&from=2027-01-20&days=3` });
    const all = slots.body.days.flatMap((d: { slots: { start: string; open: boolean }[] }) => d.slots);
    const start = all.find((x: { open: boolean }) => x.open).start;
    const made = await call("POST", "public/businesses/[slug]/bookings", { as: "phone", params: { slug: "main-street-barber" }, body: { bookingId: randomUUID(), serviceId: ids.service, staffId: null, start, customerName: "Casey", customerPhone: "555-000-0000", payment: "none" } });
    expect(made).toMatchObject({ status: 200, body: { status: "confirmed", emailed: false } });
    const [row] = await withSystem(db, (tx) => tx.select().from(schema.appointments).where(eq(schema.appointments.customerName, "Casey")));
    expect(row).toMatchObject({ customerPhone: "(563) 555-0199", customerEmail: null });
    expect((await call("GET", "users/me", { as: "phone" })).body.fullName).toBe("Casey");
    // The same number comes back to the same account.
    const again = await enter("+1 563 555 0199", (await ask("+1 563 555 0199")).body.testCode);
    expect((await call("GET", "users/me", { headers: { authorization: `Bearer ${again.body.token}` } })).body.fullName).toBe("Casey");
  });
  it("shows taken times as not open, and only opens times that can be booked", async () => {
    const [busy] = await withSystem(db, (tx) => tx.select().from(schema.appointments).where(eq(schema.appointments.id, ids.marcusBooking!)));
    const date = busy!.startDatetime.toISOString().slice(0, 10);
    const { body } = await call("GET", "public/businesses/[slug]/slots", { params: { slug: "main-street-barber" }, query: `?serviceId=${ids.service}&staffId=${ids.marcus}&from=${date}&days=1` });
    expect(body.days[0].slots.find((x: { start: string }) => x.start === busy!.startDatetime.toISOString())).toMatchObject({ open: false });
    expect(body.days[0].slots.some((x: { open: boolean }) => x.open)).toBe(true);
  });
  it("stops after five wrong codes, even if the sixth is right", async () => {
    const { testCode } = (await ask("5635550188")).body;
    for (let i = 0; i < 5; i++) expect((await enter("5635550188", other(testCode))).status).toBe(401);
    expect((await enter("5635550188", testCode)).status).toBe(401);
  });
  it("expires codes, limits texts to one number, and refuses bad numbers", async () => {
    const { testCode } = (await ask("5635550177")).body;
    f.clock.now = new Date(NOW.getTime() + 11 * 60_000);
    expect((await enter("5635550177", testCode)).status).toBe(401);
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await ask("5635550166")).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await ask("12345")).status).toBe(422);
  });
  it("texts the code and never shows it once texting is on, and never shows it on a live server", async () => {
    vi.stubEnv("SMS_ENABLED", "true");
    expect((await ask("5635550155")).body).toEqual({});
    expect(f.texts).toMatchObject([{ to: "+15635550155", body: expect.stringMatching(/\d{6}/) }]);
    vi.stubEnv("SMS_ENABLED", "false");
    for (const env of ["production", ""]) {
      vi.stubEnv("APP_ENV", env);
      expect(await ask("5635550144")).toMatchObject({ status: 503, body: { error: { code: "not_configured" } } });
    }
    vi.unstubAllEnvs();
  });
  it("can't be used to run a business or join a team", async () => {
    const invite = await sign("invite", { tenantId: shop, staffId: ids.marcus! }, "1h");
    expect((await call("POST", "invite/[token]", { as: "phone", params: { token: invite } })).body.error.code).toBe("email_needed");
    await expect(withSystem(db, (tx) => tx.update(schema.users).set({ role: "owner" }).where(eq(schema.users.phoneLogin, "+15635550199")))).rejects.toThrow();
  });
});

describe("one business cannot reach another", () => {
  it("answers 404 for ids that belong to someone else", async () => {
    const service = { name: "Hacked", description: null, priceCents: 1, durationMins: 30, bufferMins: 0, isActive: true };
    const results = [
      await call("PUT", "owner/services/[id]", { as: "rival", params: { id: ids.service! }, body: service }),
      await call("PATCH", "owner/staff/[id]", { as: "rival", params: { id: ids.marcus! }, body: { displayName: "Hacked" } }),
      await call("POST", "owner/staff/[id]/invite", { as: "rival", params: { id: ids.marcus! } }),
      await call("PATCH", "owner/appointments/[id]", { as: "rival", params: { id: ids.marcusBooking! }, body: { status: "canceled" } }),
    ];
    expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    const list = await call("GET", "owner/appointments", { as: "rival", query: "?from=2027-01-01T00:00:00Z&to=2027-01-31T00:00:00Z" });
    expect(list).toMatchObject({ status: 200, body: { appointments: [] } });
  });
});

describe("staff", () => {
  it("see and change only their own bookings", async () => {
    const list = await call("GET", "owner/appointments", { as: "staff", query: "?from=2027-01-01T00:00:00Z&to=2027-01-31T00:00:00Z" });
    expect(list.body.appointments.length).toBeGreaterThan(0);
    expect(new Set(list.body.appointments.map((a: { staffId: string }) => a.staffId))).toEqual(new Set([ids.elena]));
    expect((await call("PATCH", "owner/appointments/[id]", { as: "staff", params: { id: ids.marcusBooking! }, body: { status: "completed" } })).status).toBe(403);
    expect((await call("PATCH", "owner/appointments/[id]", { as: "staff", params: { id: ids.elenaBooking! }, body: { status: "completed" } })).status).toBe(200);
  });
});

describe("sessions", () => {
  it("blocks changes sent from other websites with a signed-in cookie", async () => {
    const body = { cancellationWindowHours: 24 };
    const cookie = tokens.owner!;
    expect((await call("PATCH", "owner/business", { cookie, body, headers: { origin: "https://evil.example" } })).body.error.code).toBe("bad_origin");
    expect((await call("PATCH", "owner/business", { cookie, body })).body.error.code).toBe("bad_origin");
    expect((await call("PATCH", "owner/business", { cookie, body, headers: { origin: "http://localhost:3000" } })).status).toBe(200);
  });
  it("gives a token only to the app, and rejects tampered ones", async () => {
    const body = { email: "marcus@mainstreetbarber.example.com", password: "test-password" };
    expect((await call("POST", "auth/login", { body })).body.token).toBeUndefined();
    expect((await call("POST", "auth/login", { body, headers: { "x-rivbend-client": "mobile" } })).body.token).toBeTypeOf("string");
    expect((await call("POST", "auth/login", { body: { ...body, password: "wrong-password" } })).status).toBe(401);
    tokens.bad = `${tokens.owner!.slice(0, -4)}AAAA`;
    expect((await call("GET", "users/me", { as: "bad" })).status).toBe(401);
  });
  it("slows down password guessing even when the caller changes address", async () => {
    const body = { email: "elena@mainstreetbarber.example.com", password: "wrong-password" };
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) codes.push((await call("POST", "auth/login", { body })).status);
    expect(codes[0]).toBe(401);
    expect(codes.at(-1)).toBe(429);
  });
  it("never sends secrets to the browser", async () => {
    const text = JSON.stringify([(await call("GET", "users/me", { as: "owner" })).body, (await call("GET", "owner/dashboard", { as: "owner" })).body, (await call("GET", "public/businesses/[slug]", { params: { slug: "main-street-barber" } })).body]);
    expect(text).not.toMatch(/passwordHash|scrypt|squareAccessToken|squareRefreshToken|square_access/i);
    const shopPage = await call("GET", "public/businesses/[slug]", { params: { slug: "main-street-barber" } });
    expect(JSON.stringify(shopPage.body)).not.toMatch(/marcus@|elena@|userId/);
  });
  it("refuses to run a staging server without HTTPS", () => {
    vi.stubEnv("APP_ENV", "staging");
    expect(() => config.baseUrl).toThrow(/https/);
    vi.stubEnv("APP_BASE_URL", "https://staging.example");
    expect(config.baseUrl).toBe("https://staging.example");
    vi.unstubAllEnvs();
  });
  it("runs scheduled jobs only with the secret", async () => {
    expect((await call("POST", "jobs")).status).toBeGreaterThanOrEqual(400);
    expect((await call("POST", "jobs", { headers: { "x-jobs-secret": "wrong" } })).status).toBeGreaterThanOrEqual(400);
    expect((await call("POST", "jobs", { headers: { "x-jobs-secret": "test-only-jobs-secret" } })).status).toBe(200);
  });
});
