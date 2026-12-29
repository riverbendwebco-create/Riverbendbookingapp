import { formatMoney, type SubscriptionStatus } from "@rivbend/shared";
import Link from "next/link";
import { Button, PageTitle } from "@/components/ui";
import { adminOverview } from "@/lib/server/businesses";
import { requireAdmin } from "@/lib/server/guard";
import { live } from "@/lib/server/live";

const STATUS: Record<SubscriptionStatus, string> = { active: "Active", trialing: "Trial", past_due: "Past due", canceled: "Canceled" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const s = live();
  const o = await adminOverview(s.db, q, s.now());
  return (
    <>
      <PageTitle title={`${formatMoney(o.mrrCents)} a month`}>From {o.active} paying {o.active === 1 ? "business" : "businesses"}. {o.trialing} on trial, {o.pastDue} past due, {o.canceled} canceled.</PageTitle>
      <form className="mb-5 flex max-w-xl gap-3" role="search">
        <input name="q" defaultValue={q} aria-label="Search businesses" placeholder="Business, link or owner's email" className="min-h-11 min-w-0 grow rounded-lg border border-[#8497a5] px-3" />
        <Button type="submit" kind="secondary">Search</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full min-w-3xl text-left">
          <thead><tr className="border-b border-ink">{["Business", "Owner", "Status", "Square", "New bookings, 30 days", "Joined"].map((h) => <th key={h} className="py-2 pr-4 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {o.businesses.map((b) => (
              <tr key={b.id} className="border-b border-line align-top">
                <td className="py-3 pr-4"><Link className="font-bold underline underline-offset-4" href={`/admin/businesses/${b.id}`}>{b.businessName}</Link></td>
                <td className="py-3 pr-4">{b.ownerName}<span className="block text-sm text-muted">{b.ownerEmail}</span></td>
                <td className="py-3 pr-4">{STATUS[b.status]}</td>
                <td className="py-3 pr-4">{b.squareConnected ? "Connected" : "No"}</td>
                <td className="py-3 pr-4 tabular-nums">{b.bookings30d}</td>
                <td className="py-3">{b.createdAt.toLocaleDateString("en-US", { timeZone: "America/Chicago", dateStyle: "medium" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {o.businesses.length === 0 && <p className="py-6 text-muted">No businesses match.</p>}
      </div>
    </>
  );
}
