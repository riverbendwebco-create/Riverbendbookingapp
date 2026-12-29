"use client";
import { CATEGORY_LABELS, BUSINESS_CATEGORIES, parseMoney, slugify, slugSchema, type BusinessCategory, type OnboardingInput, type ScheduleInput } from "@rivbend/shared";
import { useState } from "react";
import { defaultHours, HoursEditor } from "@/components/hours-editor";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button, Input, LinkButton, Notice, Select } from "@/components/ui";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";

const STARTERS: Record<BusinessCategory, [string, string, string][]> = {
  barbershop: [["Haircut", "30", "30"], ["Beard Trim", "20", "20"]],
  salon: [["Cut & Style", "55", "60"], ["Color", "95", "120"]],
  spa: [["60-Minute Massage", "90", "60"], ["Facial", "75", "60"]],
  auto_detailing: [["Interior Detail", "120", "120"], ["Full Detail", "220", "240"]],
  studio: [["Private Session", "60", "60"]],
  contractor: [["Estimate Visit", "0", "60"]],
  other: [["", "", "30"]],
};
const STEPS = ["Your business", "Your hours", "Your services", "Your team"];
type Row = { name: string; price: string; mins: string };

export function Wizard({ ownerName, email }: { ownerName: string; email: string }) {
  const [step, setStep] = useState(0);
  const [b, setB] = useState({ businessName: "", category: "barbershop" as BusinessCategory, phone: "", city: "", state: "", address: "", zip: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const [slug, setSlug] = useState<string | null>(null);
  const [hours, setHours] = useState<ScheduleInput[]>(defaultHours);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [team, setTeam] = useState<string[]>([ownerName]);
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();

  const link = slug ?? slugify(b.businessName);
  const services = rows ?? STARTERS[b.category].map(([name, price, mins]) => ({ name, price, mins }));
  const field = (key: keyof typeof b) => ({ value: b[key], onChange: (e: { target: { value: string } }) => setB({ ...b, [key]: e.target.value }) });
  const setRow = (i: number, patch: Partial<Row>) => setRows(services.map((r, j) => (i === j ? { ...r, ...patch } : r)));

  const problem = (): string | null => {
    if (step === 0 && !slugSchema.safeParse(link).success) return "Your booking link needs at least 3 letters or numbers.";
    if (step === 1 && hours.length === 0) return "Choose at least one open day.";
    if (step === 1 && hours.some((h) => h.startTime >= h.endTime)) return "Each day's end time must be after its start time.";
    if (step === 2 && services.some((r) => !r.name.trim() || parseMoney(r.price) === null || !(Number(r.mins) >= 5))) return "Give each service a name, a price and at least 5 minutes.";
    if (step === 3 && team.some((n) => !n.trim())) return "Give each person a name.";
    return null;
  };
  const next = () => {
    const issue = problem();
    setError(issue);
    if (issue) return;
    if (step < STEPS.length - 1) return setStep(step + 1);
    void run(async () => {
      const input: OnboardingInput = {
        business: { ...b, slug: link, email, primaryColor: "#0A0A0A", bookingLeadTimeMins: 60, cancellationWindowHours: 24, requireDeposit: false },
        hours,
        services: services.map((r) => ({ name: r.name, priceCents: parseMoney(r.price)!, durationMins: Number(r.mins) })),
        staff: team.map((displayName) => ({ displayName })),
      };
      await request("/api/onboarding", "POST", input);
      setDone(link);
    });
  };

  if (done) {
    return (
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Your booking page is live</h1>
        <p className="mt-3">Customers can book at:</p>
        <p className="mt-2 rounded-lg bg-mist px-4 py-3 font-semibold [overflow-wrap:anywhere]">{window.location.origin}/book/{done}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href="/dashboard">Go to your calendar</LinkButton>
          <a href={`/book/${done}`} target="_blank" className="inline-flex min-h-11 items-center px-2 font-semibold underline underline-offset-4">See your page</a>
        </div>
        <p className="mt-6 text-muted">Before your trial ends, add a card in Settings under Billing to keep online booking on. To take deposits, connect Square in Settings under Payments.</p>
      </div>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); next(); }}>
      <p className="text-muted">Step {step + 1} of {STEPS.length}</p>
      <div className="my-2 h-1 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-ink" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      <h1 className="mb-6 mt-4 text-3xl font-bold tracking-tight">{STEPS[step]}</h1>

      {step === 0 && (
        <div className="space-y-4">
          <Input label="Business name" required maxLength={120} autoComplete="organization" {...field("businessName")} />
          <Input label="Booking link" required value={link} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} hint={`Customers will book at /book/${link || "your-business"}`} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type of business" {...field("category")} onChange={(e) => { setB({ ...b, category: e.target.value as BusinessCategory }); setRows(null); }}>
              {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </Select>
            <Input label="Phone" type="tel" autoComplete="tel" {...field("phone")} />
          </div>
          <Input label="Street address (optional)" autoComplete="street-address" {...field("address")} />
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
            <Input label="City" autoComplete="address-level2" {...field("city")} />
            <Input label="State" autoComplete="address-level1" {...field("state")} />
            <Input label="ZIP" autoComplete="postal-code" inputMode="numeric" {...field("zip")} />
          </div>
          <TimezoneSelect {...field("timezone")} />
        </div>
      )}
      {step === 1 && (<><p className="mb-4 text-muted">Everyone starts with these hours. You can change each person&apos;s later.</p><HoursEditor value={hours} onChange={setHours} /></>)}
      {step === 2 && (
        <div className="space-y-5">
          {services.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-3 border-b border-line pb-5 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
              <Input wrapper="col-span-2 sm:col-span-1" label="Service" value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
              <Input label="Price ($)" inputMode="decimal" value={r.price} onChange={(e) => setRow(i, { price: e.target.value })} />
              <Input label="Minutes" inputMode="numeric" value={r.mins} onChange={(e) => setRow(i, { mins: e.target.value.replace(/\D/g, "") })} />
              <Button kind="quiet" disabled={services.length === 1} aria-label={`Remove ${r.name || "service"}`} onClick={() => setRows(services.filter((_, j) => j !== i))}>Remove</Button>
            </div>
          ))}
          <Button kind="secondary" onClick={() => setRows([...services, { name: "", price: "", mins: "30" }])}>Add a service</Button>
        </div>
      )}
      {step === 3 && (
        <div className="space-y-4">
          <p className="text-muted">Customers choose from these names. The first one is you.</p>
          {team.map((name, i) => (
            <div key={i} className="flex items-end gap-3">
              <Input wrapper="grow" label={i === 0 ? "You" : `Person ${i + 1}`} value={name} onChange={(e) => setTeam(team.map((n, j) => (i === j ? e.target.value : n)))} />
              {i > 0 && <Button kind="quiet" onClick={() => setTeam(team.filter((_, j) => j !== i))}>Remove</Button>}
            </div>
          ))}
          <Button kind="secondary" onClick={() => setTeam([...team, ""])}>Add a person</Button>
        </div>
      )}

      {error && <div className="mt-5"><Notice kind="error">{error}</Notice></div>}
      <div className="mt-8 flex justify-between gap-3">
        <Button kind="secondary" disabled={step === 0 || busy} onClick={() => { setError(null); setStep(step - 1); }}>Back</Button>
        <Button type="submit" busy={busy}>{step === STEPS.length - 1 ? "Create booking page" : "Continue"}</Button>
      </div>
    </form>
  );
}
