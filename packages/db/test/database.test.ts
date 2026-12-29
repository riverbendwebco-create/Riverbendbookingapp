import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, withSystem, withTenant, type Database } from "../src/client";
import { assertDisposableDatabase, assertNotProduction, loadLocalEnv, requireEnv } from "../src/env";
import { runMigrations } from "../src/migrate";
import { hashPassword, verifyPassword } from "../src/password";
import { appointments, services, staffMembers, staffSchedules, staffServices, tenants, users } from "../src/schema";
import { seed } from "../src/seed-data";

let db: Database;
let pool: ReturnType<typeof createDatabase>["pool"];
let shopA: string;
let shopB: string;
let staffB: string;
let serviceB: string;

/** Drizzle wraps PostgreSQL errors; the code is on the cause. */
const code = (p: Promise<unknown>) => p.then(() => "no error", (e) => e.cause?.code ?? String(e));

beforeAll(async () => {
  loadLocalEnv();
  const url = requireEnv("TEST_DATABASE_URL");
  assertDisposableDatabase(url);
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must end in _test: it is wiped.");
  ({ db, pool } = createDatabase(url));
  // Start from empty so the migrations themselves are tested every time.
  await pool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
  await pool.query("DROP SCHEMA public CASCADE");
  await pool.query("CREATE SCHEMA public");
  await runMigrations(db);

  ({ tenantId: shopA } = await seed(db, "test-password"));
  await withSystem(db, async (tx) => {
    const [owner] = await tx.insert(users).values({ email: "b@example.com", fullName: "Owner B", role: "owner" }).returning();
    const [t] = await tx.insert(tenants).values({ ownerUserId: owner!.id, businessName: "Shop B", slug: "shop-b", category: "salon" }).returning();
    shopB = t!.id;
    const [s] = await tx.insert(staffMembers).values({ tenantId: shopB, displayName: "B Staff" }).returning();
    staffB = s!.id;
    const [v] = await tx.insert(services).values({ tenantId: shopB, name: "B Service", priceCents: 100, durationMins: 30 }).returning();
    serviceB = v!.id;
  });
});
afterAll(() => pool?.end());

const booking = (from: string, to: string, until = to) => ({
  tenantId: shopB,
  staffId: staffB,
  serviceId: serviceB,
  customerName: "Test",
  priceCents: 100,
  startDatetime: new Date(from),
  endDatetime: new Date(to),
  blockedUntil: new Date(until),
});

describe("tenant isolation", () => {
  it("forces row-level security on every table", async () => {
    const { rows } = await pool.query(
      `SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p')
       AND NOT (relrowsecurity AND relforcerowsecurity)`,
    );
    expect(rows).toEqual([]);
  });

  it("shows each business only its own rows in every tenant table", async () => {
    const { rows } = await pool.query(
      `SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tenant_id'`,
    );
    expect(rows).toHaveLength(6);
    for (const { table_name } of rows) {
      const seen = await withTenant(db, shopB, (tx) =>
        tx.execute(sql`SELECT count(*)::int AS n FROM ${sql.identifier(table_name)} WHERE tenant_id <> ${shopB}`),
      );
      expect(seen.rows[0], table_name).toEqual({ n: 0 });
    }
    expect(await withTenant(db, shopA, (tx) => tx.select().from(staffMembers))).toHaveLength(3);
    expect(await withTenant(db, shopB, (tx) => tx.select().from(tenants))).toMatchObject([{ slug: "shop-b" }]);
  });

  it("blocks writing to another business", async () => {
    const insert = withTenant(db, shopA, (tx) => tx.insert(staffMembers).values({ tenantId: shopB, displayName: "Intruder" }));
    expect(await code(insert)).toBe("42501");
    const update = await withTenant(db, shopA, (tx) =>
      tx.update(services).set({ priceCents: 1 }).where(eq(services.id, serviceB)).returning(),
    );
    expect(update).toEqual([]);
    const remove = await withTenant(db, shopA, (tx) => tx.delete(staffMembers).where(eq(staffMembers.id, staffB)).returning());
    expect(remove).toEqual([]);
  });

  it("blocks linking to another business's staff or services, even for system code", async () => {
    const link = withSystem(db, (tx) => tx.insert(staffServices).values({ tenantId: shopA, staffId: staffB, serviceId: serviceB }));
    expect(await code(link)).toBe("23503");
  });

  it("keeps accounts, webhooks and billing fields away from business logins", async () => {
    expect(await code(withTenant(db, shopA, (tx) => tx.select().from(users)))).toBe("42501");
    expect(await code(withTenant(db, shopA, (tx) => tx.execute(sql`SELECT * FROM webhook_events`)))).toBe("42501");
    expect(await code(withTenant(db, shopA, (tx) => tx.update(tenants).set({ subscriptionStatus: "active" })))).toBe("42501");
    const renamed = await withTenant(db, shopB, (tx) => tx.update(tenants).set({ businessName: "Shop B2" }).returning({ slug: tenants.slug }));
    expect(renamed).toEqual([{ slug: "shop-b" }]);
  });

  it("does not leak the tenant to the next query on the same connection", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE rivbend_app");
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [shopB]);
      await client.query("COMMIT");
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE rivbend_app");
      expect((await client.query("SELECT * FROM staff_members")).rows).toEqual([]);
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  });

  it("returns nothing when a hosted login forgets to pick a role", async (ctx) => {
    const { rows } = await pool.query("SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user");
    if (rows[0].bypass) ctx.skip(); // The local Docker login is a superuser, which PostgreSQL never restricts.
    expect(await db.select().from(tenants)).toEqual([]);
  });
});

describe("double booking", () => {
  const add = (...args: Parameters<typeof booking>) =>
    withTenant(db, shopB, (tx) => tx.insert(appointments).values(booking(...args)).returning());

  it("rejects overlaps and buffer time, allows back-to-back, frees canceled slots", async () => {
    const [first] = await add("2027-02-01T15:00Z", "2027-02-01T15:30Z", "2027-02-01T15:45Z");
    expect(await code(add("2027-02-01T15:15Z", "2027-02-01T15:45Z"))).toBe("23P01");
    expect(await code(add("2027-02-01T15:30Z", "2027-02-01T16:00Z"))).toBe("23P01");
    expect(await code(add("2027-02-01T15:45Z", "2027-02-01T16:15Z"))).toBe("no error");
    await withTenant(db, shopB, (tx) => tx.update(appointments).set({ status: "canceled" }).where(eq(appointments.id, first!.id)));
    expect(await code(add("2027-02-01T15:00Z", "2027-02-01T15:30Z"))).toBe("no error");
  });

  it("lets exactly one of 10 simultaneous requests win", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => code(add("2027-02-02T15:00Z", "2027-02-02T15:30Z"))),
    );
    expect(results.filter((r) => r === "no error")).toHaveLength(1);
    // A loser gets "slot taken", or "deadlock" when several wait on each other. Neither books.
    expect(results.every((r) => ["no error", "23P01", "40P01"].includes(r))).toBe(true);
  });
});

describe("seed", () => {
  it("can run again and on any day of the week without duplicates or clashes", async () => {
    // Includes days next to both 2027 clock changes.
    for (const day of ["2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-03-13", "2027-11-06"]) {
      ({ tenantId: shopA } = await seed(db, "test-password", new Date(`${day}T18:00:00Z`)));
    }
    const counts = await withTenant(db, shopA, async (tx) => [
      await tx.$count(staffMembers),
      await tx.$count(services),
      await tx.$count(appointments),
    ]);
    expect(counts).toEqual([3, 6, 17]);
  });

  it("puts every booking inside that barber's shift", async () => {
    const outside = await withTenant(db, shopA, (tx) =>
      tx.execute(sql`
        SELECT a.id FROM ${appointments} a JOIN ${tenants} t ON t.id = a.tenant_id
        WHERE NOT EXISTS (
          SELECT 1 FROM ${staffSchedules} s WHERE s.staff_id = a.staff_id AND s.is_working
            AND s.day_of_week = extract(dow FROM a.start_datetime AT TIME ZONE t.timezone)
            AND s.start_time <= to_char(a.start_datetime AT TIME ZONE t.timezone, 'HH24:MI')
            AND s.end_time >= to_char(a.end_datetime AT TIME ZONE t.timezone, 'HH24:MI'))`),
    );
    expect(outside.rows).toEqual([]);
  });
});

describe("guards", () => {
  it("refuses production settings", () => {
    expect(() => assertNotProduction({ APP_ENV: "production" } as NodeJS.ProcessEnv)).toThrow();
    expect(() => assertNotProduction({} as NodeJS.ProcessEnv)).toThrow();
    expect(() => assertNotProduction({ APP_ENV: "staging", SQUARE_ENVIRONMENT: "production" } as never)).toThrow();
    expect(() => assertDisposableDatabase("postgresql://h/rivbend")).toThrow();
    expect(() => assertDisposableDatabase("postgresql://h/rivbend_staging")).not.toThrow();
  });
  it("hashes passwords", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});
