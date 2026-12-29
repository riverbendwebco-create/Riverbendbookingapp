import "server-only";
import { assertNotProduction, createDatabase, requireEnv, type Database } from "@rivbend/db";

const cache = globalThis as unknown as { rivbendDb?: Database };

/** One connection pool per server process, kept across hot reloads. */
export function getDb(): Database {
  if (!cache.rivbendDb) {
    assertNotProduction();
    cache.rivbendDb = createDatabase(requireEnv("DATABASE_URL")).db;
  }
  return cache.rivbendDb;
}
