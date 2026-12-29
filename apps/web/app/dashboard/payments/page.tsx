import { PageTitle, Notice } from "@/components/ui";
import { dashboard } from "@/lib/server/businesses";
import { config } from "@/lib/server/config";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { PaymentSettings } from "./settings";

const RESULT: Record<string, ["ok" | "warn" | "error", string]> = {
  connected: ["ok", "Square is connected. Customers can now pay online."],
  declined: ["warn", "You didn't approve the connection, so nothing changed."],
  expired: ["warn", "That took too long or was opened in another browser. Please try again."],
  failed: ["error", "Square didn't finish connecting. Please try again."],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ square?: string }> }) {
  const { tenantId } = await requireOwner();
  const s = live();
  const { business, services } = await dashboard(s.db, tenantId, s.trialDays, s.now());
  const result = RESULT[(await searchParams).square ?? ""];
  return (
    <div className="max-w-2xl">
      <PageTitle title="Payments">Take deposits or full payment when customers book. Money goes straight to your own Square account.</PageTitle>
      {result && <div className="mb-6"><Notice kind={result[0]}>{result[1]}</Notice></div>}
      <PaymentSettings connected={business.squareConnected} available={config.square.configured} requireDeposit={business.requireDeposit} withDeposit={services.filter((x) => x.isActive && x.depositCents).length} />
    </div>
  );
}
