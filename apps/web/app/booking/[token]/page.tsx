import { assertCustomerCanCancel } from "@rivbend/db";
import { formatMoney, formatWhen } from "@rivbend/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Chevron } from "@/components/app-ui";
import { LinkButton, Notice } from "@/components/ui";
import { bookingDetails, type BookingClaims } from "@/lib/server/bookings";
import { live } from "@/lib/server/live";
import { loadAppointment } from "@/lib/server/payments";
import { verify } from "@/lib/server/signed";
import { CancelBooking } from "./cancel";

export const metadata: Metadata = { title: "Your booking" };

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const claims = await verify<BookingClaims>("manage", token);
  const s = live();
  const row = claims && (await loadAppointment(s, claims.tenantId, claims.appointmentId).catch(() => null));
  if (!row) return <div className="app min-h-dvh"><main className="mx-auto max-w-lg px-5 py-10"><Notice kind="error">We couldn&apos;t find that booking. The link may have expired.</Notice></main></div>;
  const { tenant, service, staff } = await bookingDetails(s, row);
  let blocked: string | null = null;
  try {
    assertCustomerCanCancel(row, tenant, s.now());
  } catch (e) {
    blocked = (e as Error).message;
  }
  const refund = row.depositPaidCents - row.refundedCents;
  const title = { confirmed: "You're booked", canceled: "This booking is canceled", completed: "Thanks for coming in", no_show: "This booking was missed", pending_payment: "Waiting for payment" }[row.status];
  const facts: [string, string][] = [
    ["When", formatWhen(row.startDatetime, tenant.timezone)],
    ["What", `${service.name} with ${staff.displayName}`],
    ["Where", [tenant.businessName, tenant.address, tenant.city, tenant.state].filter(Boolean).join(", ")],
    ["Price", formatMoney(row.priceCents)],
    ...(row.depositPaidCents > 0 ? ([["Paid online", formatMoney(row.depositPaidCents)]] as [string, string][]) : []),
    ...(row.refundedCents > 0 ? ([["Refunded", formatMoney(row.refundedCents)]] as [string, string][]) : []),
  ];
  return (
    <div className="app min-h-dvh">
    <main className="mx-auto max-w-lg px-6 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <Link href="/bookings" aria-label="Bookings" className="-ml-3 mb-6 grid size-12 place-items-center rounded-full hover:bg-(--surface)"><Chevron back /></Link>
      <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
      <dl className="my-6 divide-y divide-(--edge) border-y border-(--edge)">
        {facts.map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-3 py-4"><dt className="text-(--soft)">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>
      {row.status === "confirmed" && (blocked ? <p className="text-(--soft)">{blocked}{tenant.phone && ` ${tenant.phone}`}</p> : <CancelBooking token={token} refund={refund > 0 ? formatMoney(refund) : null} />)}
      {row.status !== "confirmed" && <LinkButton href={`/book/${tenant.slug}`}>Book again</LinkButton>}
    </main>
    </div>
  );
}
