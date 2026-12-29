import { formatMoney, formatWhen } from "@rivbend/shared";
import type { Metadata } from "next";
import { Notice, LinkButton } from "@/components/ui";
import { bookingDetails, manageUrl, type BookingClaims } from "@/lib/server/bookings";
import { config } from "@/lib/server/config";
import { live } from "@/lib/server/live";
import { loadAppointment } from "@/lib/server/payments";
import { verify } from "@/lib/server/signed";
import { PayForm } from "./pay-form";

export const metadata: Metadata = { title: "Pay for your booking" };

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const claims = await verify<BookingClaims>("pay", token);
  const s = live();
  const row = claims && (await loadAppointment(s, claims.tenantId, claims.appointmentId).catch(() => null));
  if (!row) return <Shell><Notice kind="error">This payment link has expired. Please book again.</Notice></Shell>;
  const { tenant, service, staff } = await bookingDetails(s, row);
  const again = <LinkButton href={`/book/${tenant.slug}`} className="mt-4">Choose a time</LinkButton>;
  if (row.status === "confirmed") return <Shell><Notice kind="ok">This booking is paid and confirmed.</Notice><LinkButton href={await manageUrl(row)} className="mt-4">View booking</LinkButton></Shell>;
  if (row.status !== "pending_payment" || row.holdExpiresAt! <= s.now()) {
    return <Shell><Notice kind="warn">The time to pay ran out, so the slot was released. You have not been charged.</Notice>{again}</Shell>;
  }
  if (!tenant.squareLocationId || !config.square.configured) return <Shell><Notice kind="error">{tenant.businessName} can&apos;t take online payments right now.</Notice>{again}</Shell>;
  const rest = row.priceCents - row.amountDueCents;
  return (
    <Shell>
      <h1 className="text-3xl font-bold tracking-tight">Pay {formatMoney(row.amountDueCents)}</h1>
      <p className="mt-2">{service.name} with {staff.displayName} at {tenant.businessName}</p>
      <p>{formatWhen(row.startDatetime, tenant.timezone)}</p>
      {rest > 0 && <p className="mt-1 text-muted">{formatMoney(rest)} is due at the appointment.</p>}
      <div className="mt-6">
        <PayForm
          token={token}
          holdUntil={row.holdExpiresAt!.toISOString()}
          applicationId={config.square.applicationId}
          locationId={tenant.squareLocationId}
          amountCents={row.amountDueCents}
          contact={{ name: row.customerName, email: row.customerEmail }}
        />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-lg px-5 py-10">{children}</main>;
}
