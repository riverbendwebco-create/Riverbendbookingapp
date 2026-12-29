import { formatDuration, formatMoney, formatWhen } from "@rivbend/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Notice, PageTitle } from "@/components/ui";
import { loadTenant } from "@/lib/server/billing";
import { billingSummary, dashboard, listAppointments } from "@/lib/server/businesses";
import { requireAdmin } from "@/lib/server/guard";
import { live } from "@/lib/server/live";

/** What the owner sees, for answering support questions. Nothing here can change it. */
export default async function SupportPreview({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const s = live();
  const tenant = await loadTenant(s, id).catch(() => notFound());
  console.log(`Support preview: admin ${admin.id} viewed business ${id}`);
  const now = s.now();
  const d = await dashboard(s.db, id, s.trialDays, now);
  const upcoming = await listAppointments(s.db, { tenantId: id, role: "owner", staffId: null }, now, new Date(now.getTime() + 14 * 86_400_000));
  const bill = billingSummary(tenant, s.trialDays);
  return (
    <>
      <Link href="/admin" className="underline underline-offset-4">All businesses</Link>
      <div className="mt-4"><PageTitle title={d.business.businessName}>{[d.business.city, d.business.state].filter(Boolean).join(", ")} <a className="underline" href={`/book/${d.business.slug}`}>/book/{d.business.slug}</a></PageTitle></div>
      <Notice>Support preview. You can look, but not change anything. Customer contact details are hidden.</Notice>
      <dl className="my-8 grid gap-4 sm:grid-cols-4">
        {([["Subscription", bill.status.replace("_", " ")], ["Trial ends", formatWhen(bill.trialEndsAt, tenant.timezone)], ["Online booking", d.business.bookingOpen ? "On" : "Off"], ["Square", d.business.squareConnected ? "Connected" : "Not connected"]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="text-lg font-bold first-letter:uppercase">{v}</dd></div>)}
      </dl>
      <div className="grid gap-10 md:grid-cols-2">
        <section><h2 className="mb-2 text-xl font-bold">Services</h2><ul className="divide-y divide-line border-y border-line">{d.services.map((x) => <li key={x.id} className="flex justify-between gap-4 py-2"><span>{x.name}{!x.isActive && " (hidden)"}</span><span>{formatMoney(x.priceCents)}, {formatDuration(x.durationMins)}</span></li>)}</ul></section>
        <section><h2 className="mb-2 text-xl font-bold">Team</h2><ul className="divide-y divide-line border-y border-line">{d.staff.map((p) => <li key={p.id} className="flex justify-between gap-4 py-2"><span>{p.displayName}{!p.isActive && " (hidden)"}</span><span>{p.offers.length} services, {new Set(p.shifts.filter((x) => x.isWorking).map((x) => x.dayOfWeek)).size} days a week</span></li>)}</ul></section>
      </div>
      <section className="mt-10"><h2 className="mb-2 text-xl font-bold">Next 14 days</h2>
        <ul className="divide-y divide-line border-y border-line">{upcoming.map((a) => <li key={a.id} className="py-2">{formatWhen(a.start, tenant.timezone)}, {a.serviceName} with {a.staffName}, {a.status.replace("_", " ")}</li>)}{upcoming.length === 0 && <li className="py-3 text-muted">No bookings.</li>}</ul>
      </section>
    </>
  );
}
