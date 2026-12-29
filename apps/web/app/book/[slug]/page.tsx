import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { textOn } from "@rivbend/shared";
import { BookingFlow } from "@/components/booking-flow";
import { publicBusiness } from "@/lib/server/businesses";
import { AppError } from "@/lib/server/errors";
import { live } from "@/lib/server/live";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ embed?: string }> };

const load = cache(async (slug: string) => {
  const s = live();
  return publicBusiness(s.db, slug, s.trialDays, s.now()).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await load((await params).slug);
  return { title: { absolute: `Book at ${b.businessName}` }, description: `Book an appointment at ${b.businessName} online.` };
}

export default async function BookPage({ params, searchParams }: Props) {
  const b = await load((await params).slug);
  const embed = (await searchParams).embed === "1";
  const place = [b.address, b.city, b.state].filter(Boolean).join(", ");
  return (
    <>
      {!embed && (
        <header style={{ background: b.primaryColor, color: textOn(b.primaryColor) }}>
          <div className="mx-auto flex max-w-2xl items-center gap-5 px-5 py-9">
            {b.logoUrl && <img src={b.logoUrl} alt="" className="size-20 shrink-0 rounded-xl bg-white object-contain" />}
            <div>
              <h1 className="text-3xl font-bold tracking-tight">{b.businessName}</h1>
              {place && <p className="mt-1">{place}</p>}
              {b.phone && <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">{b.phone}</a>}
            </div>
          </div>
        </header>
      )}
      <main className="mx-auto max-w-2xl px-5 py-8">
        {embed && <h1 className="mb-6 text-2xl font-bold">Book at {b.businessName}</h1>}
        <BookingFlow business={b} />
      </main>
      <footer className="mx-auto max-w-2xl px-5 pb-8 text-sm text-muted">Booking by Rivbend</footer>
    </>
  );
}
