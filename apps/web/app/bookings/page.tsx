import { formatWhen } from "@rivbend/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppPage } from "@/components/app-shell";
import { Chevron } from "@/components/app-ui";
import { customerBookings } from "@/lib/server/businesses";
import { manageUrl } from "@/lib/server/bookings";
import { live } from "@/lib/server/live";
import { currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Bookings" };
const STATUS: Partial<Record<string, string>> = { canceled: "Canceled", no_show: "Missed", completed: "Done" };

export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/");
  const s = live();
  const all = (await customerBookings(s.db, user.id)).filter((b) => b.a.status !== "pending_payment");
  const coming = (b: (typeof all)[number]) => b.a.status === "confirmed" && b.a.startDatetime > s.now();
  const upcoming = await Promise.all(all.filter(coming).reverse().map(async (b) => ({ ...b, url: await manageUrl(b.a) })));
  const past = all.filter((b) => !coming(b));
  return (
    <AppPage tab="bookings" title="Bookings">
      {upcoming.length === 0 && <p className="text-lg text-(--soft)">You have nothing coming up. <Link href="/" className="text-(--fg) underline underline-offset-4">Book something</Link></p>}
      <ul className="space-y-3">
        {upcoming.map(({ a, t, staff, service, url }) => (
          <li key={a.id}>
            <a href={url} className="flex items-center gap-4 rounded-3xl border border-(--edge) p-5 transition hover:border-(--fg)">
              <span className="grow"><span className="block text-xl font-semibold">{formatWhen(a.startDatetime, t.timezone)}</span><span className="mt-1 block">{service} with {staff}</span><span className="block text-(--soft)">{t.businessName}</span></span>
              <Chevron />
            </a>
          </li>
        ))}
      </ul>
      {past.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-2 text-xl font-semibold">Past</h2>
          <ul className="divide-y divide-(--edge) border-t border-(--edge)">
            {past.map(({ a, t, service }) => (
              <li key={a.id} className="flex items-center gap-4 py-4">
                <span className="grow"><span className="block font-semibold">{service} at {t.businessName}</span><span className="block text-(--soft)">{formatWhen(a.startDatetime, t.timezone)}{STATUS[a.status] && `. ${STATUS[a.status]}`}</span></span>
                <Link href={`/book/${t.slug}`} className="inline-flex min-h-11 shrink-0 items-center font-semibold underline underline-offset-4">Book again</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AppPage>
  );
}
