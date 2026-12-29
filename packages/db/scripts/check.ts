/** Prints the sample business and proves the two safety rules. Changes nothing. */
import { utcToLocal } from "@rivbend/shared";
import { asc, eq, sql } from "drizzle-orm";
import { createDatabase, withSystem, withTenant } from "../src/client";
import { assertNotProduction, loadLocalEnv, requireEnv } from "../src/env";
import { appointments, services, staffMembers, staffServices, tenants } from "../src/schema";
import { SEED_SLUG } from "../src/seed-data";

loadLocalEnv();
assertNotProduction();
const { db, pool } = createDatabase(requireEnv("DATABASE_URL"), { max: 1 });
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
let failed = false;
const report = (ok: boolean, label: string) => {
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

try {
  const [shop] = await withSystem(db, (tx) => tx.select().from(tenants).where(eq(tenants.slug, SEED_SLUG)));
  if (!shop) throw new Error("No sample data yet. Run: npm run db:seed");

  await withTenant(db, shop.id, async (tx) => {
    console.log(`\n${shop.businessName}  (/book/${shop.slug}, ${shop.timezone})\n\nPrices by barber`);
    const offers = await tx
      .select({ service: services, staff: staffMembers.displayName, custom: staffServices })
      .from(staffServices)
      .innerJoin(services, eq(services.id, staffServices.serviceId))
      .innerJoin(staffMembers, eq(staffMembers.id, staffServices.staffId))
      .orderBy(asc(services.sortOrder), asc(staffMembers.sortOrder));
    const table: Record<string, Record<string, string>> = {};
    for (const o of offers) {
      (table[o.service.name] ??= {})[o.staff] =
        `${money(o.custom.customPriceCents ?? o.service.priceCents)} / ${o.custom.customDurationMins ?? o.service.durationMins} min`;
    }
    console.table(table);

    console.log("Bookings (shop's local time)");
    const rows = await tx
      .select({ a: appointments, staff: staffMembers.displayName, service: services.name })
      .from(appointments)
      .innerJoin(staffMembers, eq(staffMembers.id, appointments.staffId))
      .innerJoin(services, eq(services.id, appointments.serviceId))
      .orderBy(asc(appointments.startDatetime));
    console.table(
      rows.map(({ a, staff, service }) => {
        const local = utcToLocal(a.startDatetime, shop.timezone);
        return { date: local.date, time: local.time, staff, service, customer: a.customerName, price: money(a.priceCents), status: a.status };
      }),
    );
  });

  const stranger = "00000000-0000-4000-8000-000000000000";
  const seen = await withTenant(db, stranger, (tx) => tx.select().from(appointments));
  report(seen.length === 0, "Another business sees none of these bookings");

  const hidden = await withTenant(db, shop.id, (tx) => tx.execute(sql`SELECT password_hash FROM users`)).then(
    () => false,
    (e) => e.cause?.code === "42501",
  );
  report(hidden, "A business login cannot read the accounts table");

  const blocked = await withTenant(db, shop.id, async (tx) => {
    const [booking] = await tx.select().from(appointments).where(eq(appointments.status, "confirmed")).limit(1);
    if (!booking) throw new Error("No confirmed booking to test with");
    const { id: _id, ...copy } = booking;
    await tx.insert(appointments).values({ ...copy, squarePaymentId: null });
    tx.rollback();
  }).then(
    () => false,
    (e) => e.cause?.code === "23P01",
  );
  report(blocked, "A second booking for the same barber and time is rejected");
} finally {
  await pool.end();
}
if (failed) process.exitCode = 1;
