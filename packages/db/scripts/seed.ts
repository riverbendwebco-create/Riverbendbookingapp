import { randomBytes } from "node:crypto";
import { createDatabase, withSystem } from "../src/client";
import { assertDisposableDatabase, assertNotProduction, loadLocalEnv, requireEnv } from "../src/env";
import { eq } from "drizzle-orm";
import { tenants } from "../src/schema";
import { seed, SEED_LOGINS, SEED_SLUG } from "../src/seed-data";

loadLocalEnv();
assertNotProduction();
const url = requireEnv("DATABASE_URL");
assertDisposableDatabase(url);

const password = process.env.SEED_PASSWORD || randomBytes(9).toString("base64url");
const { db, pool } = createDatabase(url, { max: 1 });
/** Render runs this on every deploy with --if-missing, so changes made while testing are kept. */
const keep =
  process.argv.includes("--if-missing") &&
  (await withSystem(db, (tx) => tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, SEED_SLUG)))).length > 0;
try {
  if (keep) {
    console.log("The sample shop is already there, so nothing changed.");
  } else {
    await seed(db, password);
    console.log("Seeded Main Street Barber & Grooming.\n\nSample logins (used from Phase 3):");
    console.table(SEED_LOGINS);
    console.log(process.env.SEED_PASSWORD ? "Password: the SEED_PASSWORD you set" : `Password for all of them: ${password}`);
  }
} finally {
  await pool.end();
}
