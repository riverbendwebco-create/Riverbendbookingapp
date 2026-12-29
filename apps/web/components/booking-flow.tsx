"use client";
import { addDays, formatDuration, formatMoney, formatTime, formatWhen, textOn, utcToLocal, type PaymentChoice } from "@rivbend/shared";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PublicBusiness } from "@/lib/server/businesses";
import { request, RequestError } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import { Button, Input, Notice, Textarea } from "./ui";

interface Day {
  date: string;
  slots: { start: string; time: string }[];
}
const DAYS = 7;
const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${date}T12:00:00Z`));
const priceRange = (prices: number[]) => {
  const low = Math.min(...prices);
  return Math.max(...prices) === low ? formatMoney(low) : `from ${formatMoney(low)}`;
};

export function BookingFlow({ business: b }: { business: PublicBusiness }) {
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | "any" | null>(null);
  const today = useMemo(() => utcToLocal(new Date(), b.timezone).date, [b.timezone]);
  const [from, setFrom] = useState(today);
  const [days, setDays] = useState<Day[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentChoice>("none");
  const [done, setDone] = useState<{ manageUrl: string } | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const bookingId = useRef<string>("");
  const { busy, error, setError, run } = useAction();

  const service = b.services.find((s) => s.id === serviceId);
  const offer = service?.staff.find((p) => p.id === staffId);
  const price = offer?.priceCents ?? (service ? Math.min(...service.staff.map((p) => p.priceCents)) : 0);
  const deposit = Math.min(service?.depositCents ?? 0, price);
  const style = { "--shop": b.primaryColor, "--on-shop": textOn(b.primaryColor) } as React.CSSProperties;

  const load = useCallback(
    async (first: string) => {
      if (!serviceId || !staffId) return;
      setDays(null);
      setSlotError(null);
      try {
        const query = new URLSearchParams({ serviceId, from: first, days: String(DAYS), ...(staffId === "any" ? {} : { staffId }) });
        const result = await request<{ days: Day[] }>(`/api/public/businesses/${b.slug}/slots?${query}`);
        setDays(result.days);
        setDate(result.days.find((d) => d.slots.length > 0)?.date ?? null);
      } catch (e) {
        setDays([]);
        setSlotError(e instanceof RequestError ? e.message : "We couldn't load times.");
      }
    },
    [b.slug, serviceId, staffId],
  );
  useEffect(() => {
    void load(from);
  }, [load, from]);

  const chooseService = (id: string) => {
    const next = b.services.find((s) => s.id === id)!;
    setServiceId(id);
    setStart(null);
    setStaffId(next.staff.length === 1 ? next.staff[0]!.id : null);
    setPayment(b.depositRequired && next.depositCents ? "deposit" : "none");
  };

  const submit = (form: FormData) =>
    run(async () => {
      bookingId.current ||= crypto.randomUUID();
      try {
        const result = await request<{ status: string; manageUrl?: string; payUrl?: string }>(`/api/public/businesses/${b.slug}/bookings`, "POST", {
          bookingId: bookingId.current,
          serviceId,
          staffId: staffId === "any" ? null : staffId,
          start,
          customerName: form.get("name"),
          customerEmail: form.get("email"),
          customerPhone: form.get("phone"),
          notes: form.get("notes"),
          payment,
        });
        if (result.payUrl) window.location.assign(result.payUrl);
        else setDone({ manageUrl: result.manageUrl! });
      } catch (e) {
        if (e instanceof RequestError && e.code === "slot_taken") {
          bookingId.current = "";
          setStart(null);
          await load(from);
        }
        throw e;
      }
    });

  if (done) {
    return (
      <div style={style} className="py-6" role="status">
        <h2 className="text-2xl font-bold">You&apos;re booked</h2>
        <p className="mt-2 text-lg">{service!.name}, {formatWhen(start!, b.timezone)}</p>
        <p className="mt-1 text-muted">We sent the details and a calendar file to your email.</p>
        <a href={done.manageUrl} target="_blank" rel="noopener" className="mt-5 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">View or cancel booking</a>
      </div>
    );
  }
  if (!b.bookingOpen) {
    return <Notice kind="warn">{b.businessName} isn&apos;t taking online bookings right now.{b.phone && ` Call ${b.phone} to book.`}</Notice>;
  }
  if (b.services.length === 0) return <Notice>{b.businessName} hasn&apos;t added any services yet.</Notice>;

  const shown = days?.find((d) => d.date === date);
  return (
    <div style={style} className="space-y-9">
      <Step title="Choose a service">
        <div className="divide-y divide-line border-y border-line">
          {b.services.map((s) => (
            <Choice key={s.id} name="service" checked={s.id === serviceId} onChange={() => chooseService(s.id)}>
              <span className="flex justify-between gap-4 font-semibold"><span>{s.name}</span><span className="shrink-0">{priceRange(s.staff.map((p) => p.priceCents))}</span></span>
              <span className="block text-muted">{formatDuration(s.durationMins)}{s.description && `. ${s.description}`}</span>
            </Choice>
          ))}
        </div>
      </Step>

      {service && (
        <Step title="Choose who you'd like">
          <div className="divide-y divide-line border-y border-line">
            {service.staff.length > 1 && (
              <Choice name="staff" checked={staffId === "any"} onChange={() => { setStaffId("any"); setStart(null); }}>
                <span className="font-semibold">First available</span>
                <span className="block text-muted">Shows every open time</span>
              </Choice>
            )}
            {service.staff.map((offered) => {
              const person = b.staff.find((p) => p.id === offered.id)!;
              return (
                <Choice key={person.id} name="staff" checked={staffId === person.id} onChange={() => { setStaffId(person.id); setStart(null); }}>
                  <span className="flex items-center gap-3">
                    {person.avatarUrl && <img src={person.avatarUrl} alt="" className="size-11 rounded-full object-cover" />}
                    <span className="grow">
                      <span className="flex justify-between gap-4 font-semibold"><span>{person.displayName}</span><span>{formatMoney(offered.priceCents)}</span></span>
                      <span className="block text-muted">{[person.title, formatDuration(offered.durationMins)].filter(Boolean).join(", ")}</span>
                    </span>
                  </span>
                </Choice>
              );
            })}
          </div>
        </Step>
      )}

      {service && staffId && (
        <Step title="Choose a time">
          <div className="mb-3 flex items-center justify-between">
            <Button kind="secondary" disabled={from <= today} onClick={() => { setStart(null); setFrom(addDays(from, -DAYS)); }}>Earlier</Button>
            <span className="font-semibold">{dayLabel(from, { month: "long", year: "numeric" })}</span>
            <Button kind="secondary" onClick={() => { setStart(null); setFrom(addDays(from, DAYS)); }}>Later</Button>
          </div>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Day">
            {(days?.length ? days : Array.from({ length: DAYS }, (_, i) => ({ date: addDays(from, i), slots: [] }))).map((d) => (
              <button
                key={d.date}
                type="button"
                disabled={d.slots.length === 0}
                aria-pressed={d.date === date}
                aria-label={dayLabel(d.date, { weekday: "long", month: "long", day: "numeric" })}
                onClick={() => { setDate(d.date); setStart(null); }}
                className="flex min-h-14 flex-col items-center justify-center rounded-lg hover:bg-shallow disabled:text-[#8a98a3] disabled:hover:bg-transparent aria-pressed:bg-(--shop) aria-pressed:text-(--on-shop)"
              >
                <span className="text-sm">{dayLabel(d.date, { weekday: "short" })}</span>
                <span className="text-lg font-bold">{Number(d.date.slice(8))}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 min-h-24" aria-live="polite">
            {slotError ? <Notice kind="error">{slotError}</Notice>
              : !days ? <p className="text-muted">Finding open times…</p>
              : !shown ? <p className="text-muted">Nothing is open these 7 days. Try later dates{staffId !== "any" && service.staff.length > 1 ? " or First available" : ""}.</p>
              : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-2" role="group" aria-label="Time">
                  {shown.slots.map((s) => (
                    <button
                      key={s.start}
                      type="button"
                      aria-pressed={s.start === start}
                      onClick={() => { setStart(s.start); bookingId.current = ""; setError(null); }}
                      className="min-h-11 rounded-lg border border-[#8497a5] font-semibold hover:bg-shallow aria-pressed:border-(--shop) aria-pressed:bg-(--shop) aria-pressed:text-(--on-shop)"
                    >
                      {formatTime(s.start, b.timezone)}
                    </button>
                  ))}
                </div>
              )}
          </div>
        </Step>
      )}

      {error && !start && <Notice kind="error">{error}</Notice>}
      {service && start && (
        <Step title="Your details">
          <form onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }} onChange={() => (bookingId.current = "")} className="space-y-4">
            <Input name="name" label="Name" autoComplete="name" required maxLength={120} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="email" type="email" label="Email" autoComplete="email" required hint="For your confirmation" />
              <Input name="phone" type="tel" label="Phone" autoComplete="tel" required />
            </div>
            <Textarea name="notes" label="Anything they should know? (optional)" maxLength={1000} />
            {b.takesPayments && (
              <fieldset>
                <legend className="mb-1 font-semibold">Payment</legend>
                <div className="divide-y divide-line border-y border-line">
                  {!(b.depositRequired && deposit > 0) && <Choice name="payment" checked={payment === "none"} onChange={() => setPayment("none")}>Pay at the appointment</Choice>}
                  {deposit > 0 && deposit < price && <Choice name="payment" checked={payment === "deposit"} onChange={() => setPayment("deposit")}>Pay a {formatMoney(deposit)} deposit now</Choice>}
                  {price > 0 && <Choice name="payment" checked={payment === "full"} onChange={() => setPayment("full")}>Pay in full now</Choice>}
                </div>
              </fieldset>
            )}
            <div className="rounded-lg bg-shallow px-4 py-3">
              <p className="font-semibold">{service.name}{offer && ` with ${b.staff.find((p) => p.id === offer.id)!.displayName}`}</p>
              <p>{formatWhen(start, b.timezone)}</p>
              <p>{offer ? formatMoney(price) : priceRange(service.staff.map((p) => p.priceCents))}</p>
            </div>
            <p className="text-sm text-muted">
              {b.cancellationWindowHours > 0 ? `You can cancel online up to ${b.cancellationWindowHours} hours before.` : "You can cancel online until it starts."}
            </p>
            {error && <Notice kind="error">{error}</Notice>}
            <button type="submit" disabled={busy} className="min-h-12 w-full rounded-lg bg-(--shop) px-4 text-lg font-bold text-(--on-shop) disabled:opacity-60">
              {busy ? "Booking…" : payment === "none" ? "Book it" : "Continue to payment"}
            </button>
          </form>
        </Step>
      )}
    </div>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-4 px-2 py-3 hover:bg-shallow has-checked:bg-shallow">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-5 shrink-0 accent-(--shop)" />
      <span className="grow">{children}</span>
    </label>
  );
}
