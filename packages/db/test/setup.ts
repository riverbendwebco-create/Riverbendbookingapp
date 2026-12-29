import { createDatabase } from "../src/client";
import { assertDisposableDatabase, loadLocalEnv, requireEnv } from "../src/env";
import { runMigrations } from "../src/migrate";

/** Connects to the test database after wiping it and running every migration. */
export async function freshDatabase() {
  loadLocalEnv();
  const url = requireEnv("TEST_DATABASE_URL");
  assertDisposableDatabase(url);
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must end in _test: it is wiped.");
  const { db, pool } = createDatabase(url);
  await pool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
  await pool.query("DROP SCHEMA public CASCADE");
  await pool.query("CREATE SCHEMA public");
  await runMigrations(db);
  return { db, pool };
}
