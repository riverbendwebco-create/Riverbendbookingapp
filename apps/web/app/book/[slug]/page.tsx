import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PhoneScreen } from "@/components/app-shell";
import { BookingFlow } from "@/components/booking-flow";
import { PhoneGate } from "@/components/phone-gate";
import { publicBusiness } from "@/lib/server/businesses";
import { AppError } from "@/lib/server/errors";
import { live } from "@/lib/server/live";
import { currentUser } from "@/lib/server/session";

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
  const user = await currentUser();
  // Browsers don't share sign-ins with pages shown inside other websites, so there we just ask for a number.
  if (!user && !embed) return <PhoneScreen><PhoneGate title={`Book at ${b.businessName}`} /></PhoneScreen>;
  return <BookingFlow business={b} embed={embed} customer={user && { name: user.fullName, email: user.email, phone: user.phoneLogin ?? user.phone }} />;
}
