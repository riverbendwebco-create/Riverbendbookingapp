import { createDatabase } from "../src/client";
import { assertNotProduction, loadLocalEnv, requireEnv } from "../src/env";
import { runMigrations } from "../src/migrate";

loadLocalEnv();
assertNotProduction();
const { db, pool } = createDatabase(requireEnv("DATABASE_URL"), { max: 1 });
try {
  await runMigrations(db);
  console.log("Migrations are up to date.");
} finally {
  await pool.end();
}
