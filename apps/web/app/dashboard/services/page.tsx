import { dashboard } from "@/lib/server/businesses";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { Services } from "./services";

export default async function Page() {
  const { tenantId } = await requireOwner();
  const s = live();
  return <Services services={(await dashboard(s.db, tenantId, s.trialDays, s.now())).services} />;
}
