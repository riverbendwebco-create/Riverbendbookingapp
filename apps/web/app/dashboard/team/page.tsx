import { dashboard } from "@/lib/server/businesses";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { Team } from "./team";

export default async function Page() {
  const { tenantId } = await requireOwner();
  const s = live();
  const { staff, services, timeOff, business } = await dashboard(s.db, tenantId, s.trialDays, s.now());
  return <Team staff={staff} services={services} timeOff={timeOff} timezone={business.timezone} />;
}
