import { PageTitle } from "@/components/ui";
import { DeleteAccount } from "@/components/delete-account";
import { dashboard } from "@/lib/server/businesses";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { SettingsForm } from "./form";

export default async function Page() {
  const { tenantId } = await requireOwner();
  const s = live();
  const { business } = await dashboard(s.db, tenantId, s.trialDays, s.now());
  return (
    <div className="max-w-2xl">
      <PageTitle title="Business">What customers see, and your booking rules.</PageTitle>
      <SettingsForm business={business} />
      <section className="mt-14 border-t border-line pt-8">
        <h2 className="mb-2 text-xl font-bold">Delete account</h2>
        <DeleteAccount owner />
      </section>
    </div>
  );
}
