import { withSystem } from "@rivbend/db";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** Healthy means connected and migrated: the role below only exists after migrations. */
export async function GET() {
  try {
    await withSystem(getDb(), (tx) => tx.execute(sql`SELECT 1 FROM tenants LIMIT 1`));
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
