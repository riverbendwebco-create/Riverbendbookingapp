import { PageTitle } from "@/components/ui";
import { dashboard } from "@/lib/server/businesses";
import { config } from "@/lib/server/config";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { EmbedBuilder } from "./embed";

export default async function Page() {
  const { tenantId } = await requireOwner();
  const s = live();
  const { business } = await dashboard(s.db, tenantId, s.trialDays, s.now());
  return (
    <>
      <PageTitle title="Your website">Share your booking link, or add booking to a website you already have.</PageTitle>
      <EmbedBuilder origin={config.baseUrl} slug={business.slug} color={business.primaryColor} name={business.businessName} />
    </>
  );
}
