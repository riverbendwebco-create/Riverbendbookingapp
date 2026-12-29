import { eq } from "drizzle-orm";
import { createDatabase, withSystem } from "../src/client";
import { assertDisposableDatabase, assertNotProduction, requireEnv } from "../src/env";
import { runMigrations } from "../src/migrate";
import { tenants } from "../src/schema";
import { seed, SEED_SLUG } from "../src/seed-data";

/**
 * Runs each time the free Render site starts, because free sites have no pre-deploy step.
 * Updates the tables, then adds the sample shop only if it is missing, so test bookings are kept.
 * One process on purpose: the free plan's small CPU makes every extra start slow.
 */
assertNotProduction();
const url = requireEnv("DATABASE_URL");
assertDisposableDatabase(url);
const { db, pool } = createDatabase(url, { max: 1 });
try {
  await runMigrations(db);
  const found = await withSystem(db, (tx) => tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, SEED_SLUG)));
  if (found.length === 0) await seed(db, requireEnv("SEED_PASSWORD"));
  console.log(found.length ? "Database ready. Kept the existing sample shop." : "Database ready. Added the sample shop.");
} finally {
  await pool.end();
}
