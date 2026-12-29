"use client";
import { formatDuration, formatMoney, formatPhone, formatWhen, startOfMonth, textOn, utcToLocal, type CalendarDay, type PaymentChoice } from "@rivbend/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { PublicBusiness } from "@/lib/server/businesses";
import { request, RequestError } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import { AppInput, BigButton, Chevron, Problem, Tile } from "./app-ui";
import { WhenPicker } from "./when-picker";

export interface Customer {
  name: string;
  email: string | null;
  /** Set when they signed in with it, so there is no need to ask. */
  phone: string | null;
}
type Step = "service" | "who" | "time" | "confirm";
const TITLES: Record<Step, string> = { service: "What would you like?", who: "Who would you like?", time: "Pick a day and time", confirm: "Confirm your booking" };

const priceRange = (prices: number[]) => {
  const low = Math.min(...prices);
  return Math.max(...prices) === low ? formatMoney(low) : `from ${formatMoney(low)}`;
};

/** One question per screen: service, person, day and time, then confirm. `embed` is inside a business's own website. */
export function BookingFlow({ business: b, customer, embed }: { business: PublicBusiness; customer: Customer | null; embed: boolean }) {
  const router = useRouter();
  const today = useMemo(() => utcToLocal(new Date(), b.timezone).date, [b.timezone]);
  const [step, setStep] = useState<Step>("service");
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | "any" | null>(null);
  const [month, setMonth] = useState(startOfMonth(today));
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentChoice>("none");
  const [done, setDone] = useState<{ manageUrl: string; emailed: boolean } | null>(null);
  const bookingId = useRef("");
  const asked = useRef(0);
  const top = useRef<HTMLHeadingElement>(null);
  const { busy, error, setError, run } = useAction();

  const service = b.services.find((s) => s.id === serviceId);
  const offer = service?.staff.find((p) => p.id === staffId);
  const person = offer && b.staff.find((p) => p.id === offer.id);
  const price = offer?.priceCents ?? (service ? Math.min(...service.staff.map((p) => p.priceCents)) : 0);
  const deposit = Math.min(service?.depositCents ?? 0, price);
  const theme = embed ? ({ "--accent": b.primaryColor, "--on-accent": textOn(b.primaryColor) } as CSSProperties) : undefined;
  const steps: Step[] = service?.staff.length === 1 ? ["service", "time", "confirm"] : ["service", "who", "time", "confirm"];

  // The phone's own Back gesture moves back one step instead of leaving.
  const go = (next: Step) => {
    window.history.pushState({ bookingStep: next }, "");
    setStep(next);
  };
  useEffect(() => {
    const back = (e: PopStateEvent) => setStep((e.state?.bookingStep as Step | undefined) ?? "service");
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step && !done) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, [step, done]);

  const load = useCallback(async () => {
    if (!serviceId || !staffId) return;
    const mine = ++asked.current;
    setDays(null);
    setSlotError(null);
    const from = month < today ? today : month;
    const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() - Number(from.slice(8)) + 1;
    try {
      const query = new URLSearchParams({ serviceId, from, days: String(count), ...(staffId === "any" ? {} : { staffId }) });
      const result = await request<{ days: CalendarDay[] }>(`/api/public/businesses/${b.slug}/slots?${query}`);
      if (mine !== asked.current) return;
      setDays(result.days);
      // Stay on the day they were looking at, if it is still in view.
      setDate((was) => (result.days.some((d) => d.date === was && d.slots.length > 0) ? was : (result.days.find((d) => d.slots.some((s) => s.open))?.date ?? null)));
    } catch (e) {
      if (mine === asked.current) setSlotError(e instanceof RequestError ? e.message : "We couldn't load times.");
    }
  }, [b.slug, serviceId, staffId, month, today]);
  useEffect(() => void load(), [load]);

  const clearTime = () => { setStart(null); setDate(null); setTaken(null); setMonth(startOfMonth(today)); };
  const chooseService = (id: string) => {
    const next = b.services.find((s) => s.id === id)!;
    setServiceId(id);
    clearTime();
    setPayment(b.depositRequired && next.depositCents ? "deposit" : "none");
    setStaffId(next.staff.length === 1 ? next.staff[0]!.id : null);
    go(next.staff.length === 1 ? "time" : "who");
  };
  const chooseStaff = (id: string) => { if (id !== staffId) { setStaffId(id); clearTime(); } go("time"); };

  const submit = (form: FormData) =>
    run(async () => {
      bookingId.current ||= crypto.randomUUID();
      try {
        const result = await request<{ manageUrl?: string; payUrl?: string; emailed: boolean }>(`/api/public/businesses/${b.slug}/bookings`, "POST", {
          bookingId: bookingId.current,
          serviceId,
          staffId: staffId === "any" ? null : staffId,
          start,
          customerName: form.get("name"),
          customerEmail: form.get("email"),
          customerPhone: customer?.phone ?? form.get("phone"),
          notes: form.get("notes"),
          payment,
        });
        if (result.payUrl) window.location.assign(result.payUrl);
        else setDone({ manageUrl: result.manageUrl!, emailed: result.emailed });
      } catch (e) {
        if (!(e instanceof RequestError) || e.code !== "slot_taken") throw e;
        bookingId.current = "";
        setStart(null);
        setTaken("Someone just booked that time. Please choose another.");
        go("time");
        void load();
      }
    });

  const shell = (children: ReactNode, footer?: ReactNode) => (
    <div style={theme} className={`app flex min-h-dvh flex-col ${embed ? "app-light" : ""}`}>
      <header className="mx-auto flex w-full max-w-4xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {step !== "service" && !done ? (
          <button type="button" aria-label="Back" onClick={() => window.history.back()} className="-ml-1 grid size-12 shrink-0 place-items-center rounded-full bg-(--surface)"><Chevron back /></button>
        ) : !embed && !done ? (
          <button type="button" aria-label="All businesses" onClick={() => router.push("/")} className="-ml-1 grid size-12 shrink-0 place-items-center rounded-full bg-(--surface)"><Chevron back /></button>
        ) : null}
        <Tile name={b.businessName} src={b.logoUrl} color={b.primaryColor} size="size-11" />
        <div className="min-w-0 grow leading-tight">
          <p className="truncate font-bold">{b.businessName}</p>
          <p className="truncate text-sm text-(--soft)">{[b.address, b.city].filter(Boolean).join(", ")}</p>
        </div>
        {b.phone && <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${b.phone}`} className="grid size-12 shrink-0 place-items-center rounded-full bg-(--surface) text-(--accent)"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-6"><path d="M21 16.5v3a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 2.5 5.200A2 2 0 0 1 4.500 3h3a1 1 0 0 1 1 .8l.8 3.500a1 1 0 0 1-.3 1L7.500 9.800a14 14 0 0 0 6.700 6.700l1.500-1.500a1 1 0 0 1 1-.3l3.500.8a1 1 0 0 1 .8 1z" /></svg></a>}
      </header>
      <main className={`mx-auto w-full grow px-4 pb-10 pt-5 ${step === "time" && !done ? "max-w-4xl" : "max-w-xl"}`}>{children}</main>
      {footer && <div className="sticky bottom-0 border-t border-(--edge) bg-(--bg)"><div className="mx-auto w-full max-w-4xl px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">{footer}</div></div>}
    </div>
  );

  if (!b.bookingOpen || b.services.length === 0) {
    return shell(<p className="py-10 text-xl">{b.businessName} isn&apos;t taking online bookings right now.{b.phone && ` Call ${b.phone} to book.`}</p>);
  }
  if (done) {
    return shell(
      <div className="app-in pt-6" role="status">
        <svg aria-hidden="true" viewBox="0 0 64 64" className="size-20"><circle cx="32" cy="32" r="32" fill="var(--accent)" /><path d="M19 33l9 9 18-19" fill="none" stroke="var(--on-accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <h1 ref={top} tabIndex={-1} className="mt-6 text-4xl font-bold tracking-tight outline-none">You&apos;re booked</h1>
        <p className="mt-3 text-2xl font-bold text-(--accent)">{formatWhen(start!, b.timezone)}</p>
        <p className="mt-1 text-lg">{service!.name}{person && ` with ${person.displayName}`}</p>
        <p className="mt-4 text-(--soft)">{done.emailed ? "We sent the details to your email." : customer?.phone && !embed ? "It's saved to your phone number. Open Rivbend any time to check or cancel it." : "Open your booking below and save the page, so you can check or cancel it."}</p>
        <div className="mt-8 space-y-3">
          <a href={done.manageUrl} {...(embed && { target: "_blank", rel: "noopener" })} className="flex min-h-14 items-center justify-center rounded-2xl bg-(--accent) text-lg font-bold text-(--on-accent)">See my booking</a>
          {!embed && <button type="button" onClick={() => window.location.assign("/")} className="min-h-14 w-full rounded-2xl bg-(--surface) text-lg font-bold">Done</button>}
        </div>
      </div>,
    );
  }

  const at = steps.indexOf(step);
  const title = (
    <>
      <div role="img" aria-label={`Step ${at + 1} of ${steps.length}`} className="mb-5 flex gap-1.5">{steps.map((s, i) => <span key={s} className={`h-1 grow rounded-full ${i <= at ? "bg-(--accent)" : "bg-(--raised)"}`} />)}</div>
      <h1 ref={top} tabIndex={-1} className="mb-5 text-3xl font-bold tracking-tight outline-none">{TITLES[step]}</h1>
    </>
  );
  const row = "flex min-h-20 w-full items-center gap-4 rounded-3xl bg-(--surface) p-4 text-left transition hover:bg-(--raised) active:scale-[0.99]";

  if (step === "who" && service) {
    return shell(
      <div key="who" className="app-in">
        {title}
        <ul className="space-y-3">
          <li>
            <button type="button" onClick={() => chooseStaff("any")} className={row}>
              <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-(--accent) text-(--on-accent)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-7"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
              <span className="grow"><span className="block text-lg font-bold">First available</span><span className="block text-(--soft)">See everyone&apos;s open times</span></span>
              <span className="shrink-0 font-bold">{priceRange(service.staff.map((p) => p.priceCents))}</span>
            </button>
          </li>
          {service.staff.map((o) => {
            const p = b.staff.find((x) => x.id === o.id)!;
            return (
              <li key={o.id}>
                <button type="button" onClick={() => chooseStaff(o.id)} className={row}>
                  <Tile round name={p.displayName} src={p.avatarUrl} />
                  <span className="grow"><span className="block text-lg font-bold">{p.displayName}</span><span className="block text-(--soft)">{[p.title, formatDuration(o.durationMins)].filter(Boolean).join(", ")}</span></span>
                  <span className="shrink-0 font-bold">{formatMoney(o.priceCents)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>,
    );
  }
  if (step === "time" && service && staffId) {
    return shell(
      <div key="time" className="app-in">
        {title}
        {taken && <div className="mb-4"><Problem>{taken}</Problem></div>}
        <WhenPicker
          today={today} timeZone={b.timezone} month={month} days={days} date={date} start={start} error={slotError} onRetry={load}
          onMonth={(m) => { setMonth(m); setStart(null); setDate(null); }}
          onDate={(d) => { setDate(d); setStart(null); }}
          onStart={(s) => { setStart(s); setTaken(null); setError(null); bookingId.current = ""; }}
        />
      </div>,
      start && <div className="flex items-center gap-4"><p className="grow leading-tight"><span className="block font-bold">{formatWhen(start, b.timezone)}</span><span className="block text-sm text-(--soft)">{service.name}{person && ` with ${person.displayName}`}</span></p><BigButton onClick={() => go("confirm")} className="!w-auto px-8">Continue</BigButton></div>,
    );
  }
  if (step === "confirm" && service && start) {
    const pays = b.takesPayments && price > 0;
    return shell(
      <form key="confirm" id="book" className="app-in" onChange={() => (bookingId.current = "")} onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        {title}
        <div className="mb-7 rounded-3xl bg-(--surface) p-5">
          <p className="text-2xl font-bold text-(--accent)">{formatWhen(start, b.timezone)}</p>
          <div className="mt-2 flex justify-between gap-4 text-lg"><span>{service.name}<span className="block text-base text-(--soft)">{[person ? `with ${person.displayName}` : "First available", formatDuration(offer?.durationMins ?? service.durationMins)].join(", ")}</span></span><span className="shrink-0 font-bold">{offer ? formatMoney(price) : priceRange(service.staff.map((p) => p.priceCents))}</span></div>
        </div>
        <div className="space-y-5">
          <AppInput name="name" label="Your name" autoComplete="name" required maxLength={120} defaultValue={customer?.name} />
          {customer?.phone ? <p className="text-(--soft)">Booking with {formatPhone(customer.phone)}</p> : <AppInput name="phone" type="tel" label="Your phone number" autoComplete="tel" required />}
          <AppInput name="email" type="email" label="Email for a confirmation" optional autoComplete="email" defaultValue={customer?.email ?? ""} />
          <AppInput name="notes" label="Anything they should know?" optional maxLength={1000} />
          {pays && (
            <fieldset className="space-y-2">
              <legend className="mb-1.5 font-semibold">Payment</legend>
              {!(b.depositRequired && deposit > 0) && <Pay checked={payment === "none"} onChange={() => setPayment("none")}>Pay at the appointment</Pay>}
              {deposit > 0 && deposit < price && <Pay checked={payment === "deposit"} onChange={() => setPayment("deposit")}>Pay a {formatMoney(deposit)} deposit now</Pay>}
              <Pay checked={payment === "full"} onChange={() => setPayment("full")}>Pay in full now</Pay>
            </fieldset>
          )}
          <p className="text-sm text-(--soft)">{b.cancellationWindowHours > 0 ? `You can cancel online up to ${b.cancellationWindowHours} hours before.` : "You can cancel online until it starts."}</p>
          {error && <Problem>{error}</Problem>}
        </div>
      </form>,
      <BigButton type="submit" form="book" busy={busy}>{payment === "none" ? "Book it" : "Continue to payment"}</BigButton>,
    );
  }
  return shell(
    <div key="service" className="app-in">
      {title}
      <ul className="space-y-3">
        {b.services.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => chooseService(s.id)} className={row}>
              <span className="grow"><span className="block text-lg font-bold">{s.name}</span>{s.description && <span className="block text-(--soft)">{s.description}</span>}<span className="mt-1 block text-sm font-semibold">{formatDuration(s.durationMins)}</span></span>
              <span className="shrink-0 text-lg font-bold">{priceRange(s.staff.map((p) => p.priceCents))}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>,
  );
}
function Pay({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl bg-(--surface) px-4 font-semibold has-checked:bg-(--raised)"><input type="radio" name="payment" checked={checked} onChange={onChange} className="size-5 accent-(--accent)" />{children}</label>;
}
