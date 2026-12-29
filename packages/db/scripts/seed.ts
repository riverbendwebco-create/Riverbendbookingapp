import { randomBytes } from "node:crypto";
import { createDatabase } from "../src/client";
import { assertDisposableDatabase, assertNotProduction, loadLocalEnv, requireEnv } from "../src/env";
import { seed, SEED_LOGINS } from "../src/seed-data";

loadLocalEnv();
assertNotProduction();
const url = requireEnv("DATABASE_URL");
assertDisposableDatabase(url);

const password = process.env.SEED_PASSWORD || randomBytes(9).toString("base64url");
const { db, pool } = createDatabase(url, { max: 1 });
try {
  await seed(db, password);
  console.log("Seeded Main Street Barber & Grooming.\n\nSample logins (used from Phase 3):");
  console.table(SEED_LOGINS);
  console.log(process.env.SEED_PASSWORD ? "Password: the SEED_PASSWORD you set" : `Password for all of them: ${password}`);
} finally {
  await pool.end();
}
