import { formatWhen } from "@rivbend/shared";
import type { Metadata } from "next";
import { AppPage, PhoneScreen } from "@/components/app-shell";
import { Chevron } from "@/components/app-ui";
import { PhoneGate } from "@/components/phone-gate";
import { ShopList } from "@/components/shop-list";
import { customerBookings, searchBusinesses } from "@/lib/server/businesses";
import { manageUrl } from "@/lib/server/bookings";
import { live } from "@/lib/server/live";
import { currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: { absolute: "Rivbend" }, description: "Book your next appointment with your phone number." };

export default async function Home() {
  const user = await currentUser();
  if (!user) return <PhoneScreen><PhoneGate title="Book your next appointment" /></PhoneScreen>;
  const s = live();
  const [shops, bookings] = await Promise.all([searchBusinesses(s.db, "", s.trialDays, s.now()), customerBookings(s.db, user.id)]);
  const next = bookings.filter((b) => b.a.status === "confirmed" && b.a.startDatetime > s.now()).at(-1);
  const first = user.fullName.trim().split(/\s+/)[0];
  return (
    <AppPage tab="book" title={first ? `Where to, ${first}?` : "Where do you want to book?"}>
      {next && (
        <a href={await manageUrl(next.a)} className="mb-8 flex items-center gap-4 rounded-3xl bg-(--accent) p-6 text-(--on-accent) transition active:scale-[0.99]">
          <span className="grow"><span className="block text-sm opacity-75">Your next booking</span><span className="mt-1 block text-xl font-semibold">{formatWhen(next.a.startDatetime, next.t.timezone)}</span><span className="block opacity-75">{next.t.businessName}</span></span>
          <Chevron />
        </a>
      )}
      <ShopList first={shops} />
    </AppPage>
  );
}
