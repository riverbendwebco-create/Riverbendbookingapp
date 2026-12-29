import { formatPhone, formatWhen } from "@rivbend/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Chevron } from "@/components/app-ui";
import { Legal, PhoneScreen } from "@/components/app-shell";
import { Mark } from "@/components/brand";
import { PhoneGate } from "@/components/phone-gate";
import { ShopList } from "@/components/shop-list";
import { SignOut } from "@/components/sign-out";
import { customerBookings, searchBusinesses } from "@/lib/server/businesses";
import { manageUrl } from "@/lib/server/bookings";
import { live } from "@/lib/server/live";
import { currentMembership, currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: { absolute: "Rivbend" }, description: "Book your next appointment with your phone number." };

export default async function Home() {
  const user = await currentUser();
  if (!user) return <PhoneScreen><PhoneGate title="Book your next appointment" /></PhoneScreen>;
  const s = live();
  const [shops, bookings, member] = await Promise.all([searchBusinesses(s.db, "", s.trialDays, s.now()), customerBookings(s.db, user.id), currentMembership()]);
  const next = bookings.filter((b) => b.a.status === "confirmed" && b.a.startDatetime > s.now()).reverse().slice(0, 3);
  const cards = await Promise.all(next.map(async (b) => ({ ...b, url: await manageUrl(b.a) })));
  const first = user.fullName.trim().split(/\s+/)[0];
  return (
    <div className="app flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="flex items-center gap-2 text-xl font-bold tracking-tight"><Mark light /> Rivbend</span>
        {member ? <Link href="/dashboard" className="inline-flex min-h-11 items-center rounded-full border border-(--edge) bg-(--surface) px-4 font-semibold hover:bg-(--raised)">My business</Link> : <SignOut />}
      </header>
      <main className="mx-auto w-full max-w-2xl grow space-y-10 px-5 pb-12 pt-8">
        {cards.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Coming up</h2>
            <ul className="space-y-3">
              {cards.map(({ a, t, staff, service, url }) => (
                <li key={a.id}>
                  <a href={url} className="flex items-center gap-4 rounded-3xl bg-(--accent) p-5 text-(--on-accent) active:scale-[0.99]">
                    <span className="grow"><span className="block text-xl font-bold">{formatWhen(a.startDatetime, t.timezone)}</span><span className="block font-semibold">{service} with {staff}</span><span className="block">{t.businessName}</span></span>
                    <Chevron />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h1 className="mb-5 text-4xl font-bold leading-[1.05] tracking-tight">{first ? `Where to, ${first}?` : "Where do you want to book?"}</h1>
          <ShopList first={shops} />
        </section>
        <p className="text-sm text-(--soft)">Signed in as {user.phoneLogin ? formatPhone(user.phoneLogin) : user.email}</p>
      </main>
      <Legal />
    </div>
  );
}
