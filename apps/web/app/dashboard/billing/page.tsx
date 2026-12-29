import { schema, withSystem } from "@rivbend/db";
import { formatWhen } from "@rivbend/shared";
import { eq } from "drizzle-orm";
import { Notice, PageTitle } from "@/components/ui";
import { loadTenant, syncSubscription } from "@/lib/server/billing";
import { billingSummary } from "@/lib/server/businesses";
import { config } from "@/lib/server/config";
import { requireOwner } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { BillingForm } from "./form";

const day = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "long" }).format(new Date(`${date}T12:00:00Z`));

export default async function Page() {
  const { tenantId } = await requireOwner();
  const s = live();
  const ready = Boolean(config.square.configured && process.env.SQUARE_ACCESS_TOKEN && process.env.SQUARE_LOCATION_ID && process.env.SQUARE_SUBSCRIPTION_PLAN_VARIATION_ID);
  const synced = ready ? await syncSubscription(s, tenantId).catch((e) => (console.error("Billing sync failed:", e), null)) : null;
  const tenant = await loadTenant(s, tenantId);
  const [owner] = await withSystem(s.db, (tx) => tx.select().from(schema.users).where(eq(schema.users.id, tenant.ownerUserId)));
  const bill = billingSummary(tenant, s.trialDays);
  const ending = synced?.subscription?.canceledDate ?? null;
  const trialOver = bill.trialEndsAt <= s.now();
  const live_ = bill.hasSubscription && bill.status !== "canceled";
  return (
    <div className="max-w-2xl">
      <PageTitle title="Billing">Rivbend is $25 a month for your whole business.</PageTitle>
      <div className="mb-6">
        {bill.status === "past_due" ? <Notice kind="error"><strong>Your last payment didn&apos;t go through, so online booking is off.</strong> {synced?.invoice?.publicUrl ? <><a className="font-semibold underline" href={synced.invoice.publicUrl} target="_blank" rel="noopener">Pay the open invoice</a>, then update your card below.</> : "Square emailed you a link to pay. Then update your card below."}</Notice>
          : bill.status === "canceled" ? <Notice kind="warn">Your subscription has ended, so online booking is off. Add a card to start again.</Notice>
          : ending ? <Notice kind="warn">Your subscription ends on {day(ending)}. Online booking stays on until then.</Notice>
          : bill.status === "active" ? <Notice kind="ok">Your subscription is active.{synced?.subscription?.chargedThroughDate && ` You're paid through ${day(synced.subscription.chargedThroughDate)}.`}</Notice>
          : live_ ? <Notice kind="ok">Your card is saved. Your first $25 payment is on {synced?.subscription?.startDate ? day(synced.subscription.startDate) : formatWhen(bill.trialEndsAt, tenant.timezone)}.</Notice>
          : trialOver ? <Notice kind="error">Your free trial has ended, so online booking is off. Add a card to turn it back on.</Notice>
          : <Notice>Your free trial runs until {formatWhen(bill.trialEndsAt, tenant.timezone)}. Add a card before then to keep online booking on.</Notice>}
      </div>
      {ready && owner ? (
        <BillingForm hasSubscription={live_} ending={ending !== null} firstChargeNow={trialOver || bill.status === "canceled"} applicationId={config.square.applicationId} locationId={config.square.locationId} contact={{ name: owner.fullName, email: owner.email }} />
      ) : <Notice kind="warn">Square test keys haven&apos;t been added to this server yet, so cards can&apos;t be saved.</Notice>}
    </div>
  );
}
