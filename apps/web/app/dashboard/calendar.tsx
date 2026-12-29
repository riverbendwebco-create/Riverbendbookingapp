"use client";
import { addDays, dayOfWeek, formatClock, formatMoney, formatTime, formatWhen, localToUtc, utcToLocal } from "@rivbend/shared";
import { useCallback, useEffect, useState } from "react";
import { Button, Checkbox, Dialog, Input, LinkButton, Notice, PageTitle, Select, Textarea } from "@/components/ui";
import { request, RequestError } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import type { Dashboard, OwnerAppointment } from "@/lib/server/businesses";

type Appt = Omit<OwnerAppointment, "start" | "end"> & { start: string; end: string };
type Props = { timezone: string; today: string; initialDate: string; staff: Dashboard["staff"]; services: Dashboard["services"]; timeOff: Dashboard["timeOff"]; open: boolean; owner: boolean };

const HOUR = 72;
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const LOOK: Record<Appt["status"], string> = {
  confirmed: "bg-ink text-white",
  completed: "bg-[#dedede] text-ink",
  no_show: "border border-field bg-white text-ink",
  pending_payment: "border-2 border-dashed border-ink bg-white text-ink",
  canceled: "bg-white text-muted line-through",
};
export const STATUS_LABEL: Record<Appt["status"], string> = { confirmed: "Booked", completed: "Done", no_show: "No-show", pending_payment: "Waiting for payment", canceled: "Canceled" };

export function Calendar({ timezone: tz, today, initialDate, staff, services, timeOff, open, owner }: Props) {
  const [date, setDate] = useState(initialDate);
  const [appts, setAppts] = useState<Appt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Appt | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const from = localToUtc(date, "00:00", tz) ?? localToUtc(date, "01:00", tz)!;
      const next = addDays(date, 1);
      const to = localToUtc(next, "00:00", tz) ?? localToUtc(next, "01:00", tz)!;
      const r = await request<{ appointments: Appt[] }>(`/api/owner/appointments?from=${from.toISOString()}&to=${to.toISOString()}`);
      setAppts(r.appointments);
      setError(null);
    } catch (e) {
      setError(e instanceof RequestError ? e.message : "We couldn't load your calendar.");
    }
  }, [date, tz]);
  useEffect(() => {
    setAppts(null);
    void load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const local = (iso: string) => mins(utcToLocal(new Date(iso), tz).time);
  const active = (appts ?? []).filter((a) => a.status !== "canceled");
  const canceled = (appts ?? []).filter((a) => a.status === "canceled");
  const day = dayOfWeek(date);
  const shifts = (id: string) => staff.find((p) => p.id === id)!.shifts.filter((s) => s.isWorking && s.dayOfWeek === day);
  const columns = staff.filter((p) => p.isActive || active.some((a) => a.staffId === p.id));
  const edges = [
    ...columns.flatMap((p) => shifts(p.id).flatMap((s) => [mins(s.startTime), mins(s.endTime)])),
    ...active.flatMap((a) => [local(a.start), Math.max(local(a.end), local(a.start) + 15)]),
  ];
  const from = Math.floor((edges.length ? Math.min(...edges) : 540) / 60);
  const to = Math.ceil((edges.length ? Math.max(...edges) : 1020) / 60);
  const top = (m: number) => ((m - from * 60) / 60) * HOUR;
  const off = timeOff.filter((t) => utcToLocal(new Date(t.start), tz).date <= date && utcToLocal(new Date(new Date(t.end).getTime() - 1), tz).date >= date);
  const heading = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${date}T12:00:00Z`));
  const total = active.filter((a) => a.status !== "no_show" && a.status !== "pending_payment").reduce((sum, a) => sum + a.priceCents, 0);

  return (
    <>
      {!open && <div className="mb-6"><Notice kind="warn">Online booking is off, so customers can&apos;t book.{owner ? <> <a className="font-semibold underline" href="/dashboard/billing">Go to Billing</a> to turn it back on.</> : " Ask the owner to check billing."}</Notice></div>}
      <PageTitle title={heading} action={<Button onClick={() => setAdding(true)}>Add a booking</Button>}>
        {appts ? `${active.length} ${active.length === 1 ? "booking" : "bookings"}${total ? `, ${formatMoney(total)}` : ""}` : "Loading…"}
      </PageTitle>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button kind="secondary" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</Button>
        <Button kind="secondary" disabled={date === today} onClick={() => setDate(today)}>Today</Button>
        <Button kind="secondary" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</Button>
        <label className="ml-auto flex items-center gap-2"><span className="sr-only">Go to date</span><input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="min-h-11 rounded-lg border border-field px-3" /></label>
      </div>
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      {off.map((t) => <div key={t.id} className="mb-3"><Notice>{t.staffId ? staff.find((p) => p.id === t.staffId)?.displayName ?? "Someone" : "Everyone"} is off {formatWhen(t.start, tz)} to {formatWhen(t.end, tz)}{t.reason && `: ${t.reason}`}</Notice></div>)}

      <div className="overflow-x-auto rounded-xl border border-line">
        <div className="grid" style={{ gridTemplateColumns: `4.5rem repeat(${Math.max(columns.length, 1)}, minmax(9.5rem, 1fr))`, minWidth: `${4.5 + columns.length * 9.5}rem` }}>
          <div className="border-b border-line" />
          {columns.map((p) => <div key={p.id} className="border-b border-l border-line px-3 py-3 font-bold">{p.displayName}</div>)}
          <div className="relative" style={{ height: (to - from) * HOUR }}>
            {Array.from({ length: to - from }, (_, i) => <span key={i} className="absolute right-2 text-sm text-muted" style={{ top: i * HOUR + (i ? -10 : 4) }}>{formatClock(`${String(from + i).padStart(2, "0")}:00`).replace(":00", "")}</span>)}
          </div>
          {columns.map((p) => (
            <div key={p.id} className="relative border-l border-line bg-mist">
              {shifts(p.id).map((s, i) => <div key={i} className="absolute inset-x-0 bg-white" style={{ top: top(mins(s.startTime)), height: top(mins(s.endTime)) - top(mins(s.startTime)) }} />)}
              {Array.from({ length: to - from }, (_, i) => i > 0 && <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * HOUR }} />)}
              {active.filter((a) => a.staffId === p.id).map((a) => {
                const height = Math.max(((Date.parse(a.end) - Date.parse(a.start)) / 3_600_000) * HOUR, 24);
                return (
                  <button key={a.id} type="button" onClick={() => setViewing(a)} aria-label={`${formatTime(a.start, tz)}, ${a.customerName}, ${a.serviceName}, ${STATUS_LABEL[a.status]}`} className={`absolute inset-x-1 overflow-hidden rounded-md px-2 text-left text-sm leading-tight hover:z-10 ${LOOK[a.status]} ${height < 46 ? "flex items-center gap-1" : "py-1"}`} style={{ top: top(local(a.start)), height: height - 2 }}>
                    <span className="block truncate font-bold">{a.customerName}</span>
                    <span className="block truncate">{formatTime(a.start, tz)}, {a.serviceName}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {canceled.length > 0 && (
        <details className="mt-5"><summary className="min-h-11 font-semibold">{canceled.length} canceled</summary>
          <ul className="divide-y divide-line">{canceled.map((a) => <li key={a.id}><button type="button" className="min-h-11 text-left hover:underline" onClick={() => setViewing(a)}>{formatTime(a.start, tz)}, {a.customerName}, {a.serviceName} with {a.staffName}</button></li>)}</ul>
        </details>
      )}
      {viewing && <Details appt={viewing} tz={tz} onClose={() => setViewing(null)} onChanged={() => { setViewing(null); void load(); }} />}
      {adding && <AddBooking date={date} tz={tz} staff={staff.filter((p) => p.isActive)} services={services.filter((s) => s.isActive)} onClose={() => setAdding(false)} onAdded={(d) => { setAdding(false); if (d === date) void load(); else setDate(d); }} />}
    </>
  );
}

function Details({ appt: a, tz, onClose, onChanged }: { appt: Appt; tz: string; onClose: () => void; onChanged: () => void }) {
  const [canceling, setCanceling] = useState(false);
  const [refund, setRefund] = useState(true);
  const { busy, error, run } = useAction();
  const paid = a.paidCents - a.refundedCents;
  const set = (status: string, extra = {}) => run(async () => { await request(`/api/owner/appointments/${a.id}`, "PATCH", { status, ...extra }); onChanged(); });
  return (
    <Dialog title={a.customerName} onClose={onClose}>
      <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
        <dt className="text-muted">When</dt><dd className="font-semibold">{formatWhen(a.start, tz)}</dd>
        <dt className="text-muted">What</dt><dd>{a.serviceName} with {a.staffName}</dd>
        <dt className="text-muted">Price</dt><dd>{formatMoney(a.priceCents)}{a.paidCents > 0 && `, ${formatMoney(a.paidCents)} paid online`}{a.refundedCents > 0 && `, ${formatMoney(a.refundedCents)} refunded`}</dd>
        <dt className="text-muted">Status</dt><dd>{STATUS_LABEL[a.status]}</dd>
        {a.customerPhone && <><dt className="text-muted">Phone</dt><dd><a className="underline" href={`tel:${a.customerPhone.replace(/[^\d+]/g, "")}`}>{a.customerPhone}</a></dd></>}
        {a.customerEmail && <><dt className="text-muted">Email</dt><dd className="[overflow-wrap:anywhere]"><a className="underline" href={`mailto:${a.customerEmail}`}>{a.customerEmail}</a></dd></>}
        {a.notes && <><dt className="text-muted">Note</dt><dd>{a.notes}</dd></>}
      </dl>
      {error && <div className="mt-4"><Notice kind="error">{error}</Notice></div>}
      {canceling ? (
        <div className="mt-5 border-t border-line pt-4">
          <p className="font-semibold">Cancel this booking?{a.customerEmail && " We'll email the customer."}</p>
          {paid > 0 && <Checkbox label={`Refund ${formatMoney(paid)}`} checked={refund} onChange={(e) => setRefund(e.target.checked)} />}
          <div className="mt-3 flex flex-wrap gap-3"><Button kind="danger" busy={busy} onClick={() => set("canceled", { refund })}>Yes, cancel it</Button><Button kind="secondary" onClick={() => setCanceling(false)}>Keep it</Button></div>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap gap-3">
          {["confirmed", "no_show"].includes(a.status) && <Button busy={busy} onClick={() => set("completed")}>Mark done</Button>}
          {["confirmed", "completed"].includes(a.status) && <Button kind="secondary" busy={busy} onClick={() => set("no_show")}>No-show</Button>}
          {["confirmed", "pending_payment"].includes(a.status) && <Button kind="secondary" onClick={() => setCanceling(true)}>Cancel booking</Button>}
        </div>
      )}
    </Dialog>
  );
}

function AddBooking({ date, tz, staff, services, onClose, onAdded }: { date: string; tz: string; staff: Props["staff"]; services: Props["services"]; onClose: () => void; onAdded: (date: string) => void }) {
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [id] = useState(() => crypto.randomUUID());
  const { busy, error, run } = useAction();
  const offered = services.filter((s) => staff.find((p) => p.id === staffId)?.offers.some((o) => o.serviceId === s.id));
  if (staff.length === 0 || services.length === 0) return <Dialog title="Add a booking" onClose={onClose}><p>Add a service and a team member first.</p><LinkButton className="mt-4" href="/dashboard/services">Go to Services</LinkButton></Dialog>;
  return (
    <Dialog title="Add a booking" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        void run(async () => {
          const start = localToUtc(f.date!, f.time!, tz);
          if (!start) throw new RequestError("That time is skipped when the clocks change. Choose another.", "bad_time");
          await request("/api/owner/appointments", "POST", { bookingId: id, staffId, serviceId: f.serviceId, start: start.toISOString(), customerName: f.name, customerEmail: f.email, customerPhone: f.phone, notes: f.notes });
          onAdded(f.date!);
        });
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Who" value={staffId} onChange={(e) => setStaffId(e.target.value)}>{staff.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</Select>
          <Select label="Service" name="serviceId" required>{offered.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Input label="Date" name="date" type="date" required defaultValue={date} />
          <Input label="Time" name="time" type="time" step={300} required defaultValue="09:00" />
        </div>
        <Input label="Customer name" name="name" required maxLength={120} />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Phone (optional)" name="phone" type="tel" /><Input label="Email (optional)" name="email" type="email" hint="Sends a confirmation" /></div>
        <Textarea label="Note (optional)" name="notes" maxLength={1000} />
        <p className="text-sm text-muted">You can book outside normal hours. Rivbend still stops double bookings.</p>
        {error && <Notice kind="error">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Add booking</Button>
      </form>
    </Dialog>
  );
}
