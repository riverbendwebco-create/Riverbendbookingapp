"use client";
import { addDays, DAY_NAMES, formatClock, formatMoney, formatWhen, localToUtc, parseMoney, type ScheduleInput } from "@rivbend/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HoursEditor } from "@/components/hours-editor";
import { Button, Checkbox, Dialog, Input, Notice, PageTitle, Select, Textarea } from "@/components/ui";
import { request, RequestError } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import type { Dashboard } from "@/lib/server/businesses";

type Person = Dashboard["staff"][number];
type Props = Pick<Dashboard, "staff" | "services" | "timeOff"> & { timezone: string };
type Open = { kind: "profile"; person: Person | null } | { kind: "hours" | "services" | "invite"; person: Person } | { kind: "off" };

const summary = (shifts: ScheduleInput[]) =>
  [1, 2, 3, 4, 5, 6, 0].flatMap((d) => {
    const day = shifts.filter((s) => s.isWorking && s.dayOfWeek === d);
    return day.length ? [`${DAY_NAMES[d]!.slice(0, 3)} ${day.map((s) => `${formatClock(s.startTime)} to ${formatClock(s.endTime)}`).join(" and ")}`] : [];
  });

export function Team({ staff, services, timeOff, timezone }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <PageTitle title="Team and hours" action={<div className="flex flex-wrap gap-3"><Button kind="secondary" onClick={() => setOpen({ kind: "off" })}>Add time off</Button><Button kind="accent" onClick={() => setOpen({ kind: "profile", person: null })}>Add a person</Button></div>}>Customers can book each person during the hours you set here.</PageTitle>
      <ul className="divide-y divide-line border-y border-line">
        {staff.map((p) => (
          <li key={p.id} className="grid gap-4 py-6 md:grid-cols-[1fr_1.2fr_auto]">
            <div>
              <h2 className="text-lg font-bold">{p.displayName}{!p.isActive && " (hidden)"}</h2>
              {p.title && <p className="text-muted">{p.title}</p>}
              <p className="text-sm text-muted">{p.offers.length} of {services.length} services{p.hasLogin && ", has a login"}</p>
            </div>
            <ul className="text-sm">{summary(p.shifts).map((line) => <li key={line}>{line}</li>)}{summary(p.shifts).length === 0 && <li className="text-muted">No hours set</li>}</ul>
            <div className="flex flex-wrap content-start gap-2 md:max-w-64">
              <Button kind="secondary" onClick={() => setOpen({ kind: "hours", person: p })}>Hours</Button>
              <Button kind="secondary" onClick={() => setOpen({ kind: "services", person: p })}>Services</Button>
              <Button kind="secondary" onClick={() => setOpen({ kind: "profile", person: p })}>Profile</Button>
              {!p.hasLogin && <Button kind="secondary" onClick={() => setOpen({ kind: "invite", person: p })}>Invite</Button>}
            </div>
          </li>
        ))}
      </ul>
      <h2 className="mb-2 mt-12 text-xl font-bold">Upcoming time off</h2>
      <ul className="divide-y divide-line border-y border-line">
        {timeOff.map((t) => <TimeOffRow key={t.id} item={t} who={t.staffId ? staff.find((p) => p.id === t.staffId)?.displayName ?? "" : "Everyone"} timezone={timezone} />)}
        {timeOff.length === 0 && <li className="py-4 text-muted">None planned.</li>}
      </ul>
      {open?.kind === "profile" && <Profile person={open.person} count={staff.length} onClose={close} />}
      {open?.kind === "hours" && <Hours person={open.person} onClose={close} />}
      {open?.kind === "services" && <Offers person={open.person} services={services} onClose={close} />}
      {open?.kind === "invite" && <Invite person={open.person} onClose={close} />}
      {open?.kind === "off" && <TimeOff staff={staff} timezone={timezone} onClose={close} />}
    </>
  );
}

function useSave(onClose: () => void) {
  const router = useRouter();
  const action = useAction();
  return { ...action, save: (task: () => Promise<unknown>) => action.run(async () => { await task(); router.refresh(); onClose(); }) };
}

function Profile({ person: p, count, onClose }: { person: Person | null; count: number; onClose: () => void }) {
  const { busy, error, save } = useSave(onClose);
  return (
    <Dialog title={p ? p.displayName : "Add a person"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const profile = { displayName: f.displayName, title: f.title, bio: f.bio, avatarUrl: f.avatarUrl, isActive: p ? f.isActive === "on" : true, sortOrder: p?.sortOrder ?? count };
        void save(() => (p ? request(`/api/owner/staff/${p.id}`, "PATCH", { profile }) : request("/api/owner/staff", "POST", profile)));
      }}>
        <Input label="Name" name="displayName" required maxLength={120} defaultValue={p?.displayName} />
        <Input label="Title (optional)" name="title" maxLength={120} defaultValue={p?.title ?? ""} />
        <Textarea label="About (optional)" name="bio" maxLength={1000} defaultValue={p?.bio ?? ""} />
        <Input label="Photo link (optional)" name="avatarUrl" type="url" placeholder="https://" defaultValue={p?.avatarUrl ?? ""} />
        {p ? <Checkbox label="Customers can book this person" name="isActive" defaultChecked={p.isActive} /> : <p className="text-muted">They start with your first person&apos;s hours and every service.</p>}
        {error && <Notice kind="error">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Save</Button>
      </form>
    </Dialog>
  );
}

function Hours({ person, onClose }: { person: Person; onClose: () => void }) {
  const [shifts, setShifts] = useState<ScheduleInput[]>(person.shifts.filter((s) => s.isWorking));
  const { busy, error, save } = useSave(onClose);
  return (
    <Dialog title={`${person.displayName}'s hours`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(() => request(`/api/owner/staff/${person.id}`, "PATCH", { shifts })); }}>
        <HoursEditor value={shifts} onChange={setShifts} />
        <p className="my-4 text-sm text-muted">Bookings already made stay as they are.</p>
        {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
        <Button type="submit" busy={busy} className="w-full">Save hours</Button>
      </form>
    </Dialog>
  );
}

function Offers({ person, services, onClose }: { person: Person; services: Props["services"]; onClose: () => void }) {
  const [on, setOn] = useState(() => new Set(person.offers.map((o) => o.serviceId)));
  const { busy, error, save } = useSave(onClose);
  return (
    <Dialog title={`${person.displayName}'s services`} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void save(async () => {
          const offers = [...on].map((serviceId) => {
            const price = String(f.get(`price-${serviceId}`) ?? "");
            const customPriceCents = price ? parseMoney(price) : null;
            if (price && customPriceCents === null) throw new RequestError("Enter prices as amounts like 45 or 45.50.", "money");
            return { serviceId, customPriceCents, customDurationMins: Number(f.get(`mins-${serviceId}`)) || null };
          });
          await request(`/api/owner/staff/${person.id}`, "PATCH", { offers });
        });
      }}>
        <p className="mb-2 text-muted">Leave price and minutes blank to use the usual ones.</p>
        <ul className="divide-y divide-line border-y border-line">
          {services.map((s) => {
            const offer = person.offers.find((o) => o.serviceId === s.id);
            return (
              <li key={s.id} className="py-3">
                <Checkbox label={s.name} checked={on.has(s.id)} onChange={(e) => setOn((old) => { const next = new Set(old); if (e.target.checked) next.add(s.id); else next.delete(s.id); return next; })} />
                {on.has(s.id) && (
                  <div className="grid grid-cols-2 gap-3 pl-8">
                    <Input label="Price ($)" name={`price-${s.id}`} inputMode="decimal" placeholder={formatMoney(s.priceCents).slice(1)} defaultValue={offer?.customPriceCents != null ? (offer.customPriceCents / 100).toFixed(2) : ""} />
                    <Input label="Minutes" name={`mins-${s.id}`} type="number" min={5} max={1440} placeholder={String(s.durationMins)} defaultValue={offer?.customDurationMins ?? ""} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {error && <div className="mt-4"><Notice kind="error">{error}</Notice></div>}
        <Button type="submit" busy={busy} className="mt-5 w-full">Save services</Button>
      </form>
    </Dialog>
  );
}

function Invite({ person, onClose }: { person: Person; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Invite ${person.displayName}`} onClose={onClose}>
      <p>They&apos;ll get their own login to see and manage only their bookings. The link works once, for 7 days.</p>
      {error && <div className="mt-4"><Notice kind="error">{error}</Notice></div>}
      {url ? (
        <><p className="my-4 rounded-lg bg-shallow p-3 text-sm [overflow-wrap:anywhere]">{url}</p><Button onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</Button></>
      ) : (
        <Button className="mt-4" busy={busy} onClick={() => run(async () => setUrl((await request<{ url: string }>(`/api/owner/staff/${person.id}/invite`, "POST")).url))}>Create link</Button>
      )}
    </Dialog>
  );
}

function TimeOff({ staff, timezone, onClose }: { staff: Person[]; timezone: string; onClose: () => void }) {
  const router = useRouter();
  const [allDay, setAllDay] = useState(true);
  const [clash, setClash] = useState<number | null>(null);
  const { busy, error, run } = useAction();
  if (clash !== null) {
    return <Dialog title="Time off saved" onClose={onClose}><Notice kind="warn">{clash} {clash === 1 ? "booking is" : "bookings are"} already on the calendar during that time. {clash === 1 ? "It hasn't" : "They haven't"} been canceled. Check the calendar and call those customers.</Notice><Button className="mt-5" onClick={onClose}>OK</Button></Dialog>;
  }
  return (
    <Dialog title="Add time off" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        void run(async () => {
          const start = localToUtc(f.from!, allDay ? "00:00" : f.fromTime!, timezone);
          const end = localToUtc(allDay ? addDays(f.to!, 1) : f.to!, allDay ? "00:00" : f.toTime!, timezone);
          if (!start || !end) throw new RequestError("One of those times is skipped when the clocks change. Choose another.", "bad_time");
          const r = await request<{ existingBookings: number }>("/api/owner/time-off", "POST", { staffId: f.staffId || null, start: start.toISOString(), end: end.toISOString(), reason: f.reason });
          router.refresh();
          if (r.existingBookings > 0) setClash(r.existingBookings);
          else onClose();
        });
      }}>
        <Select label="Who" name="staffId"><option value="">Everyone (closed)</option>{staff.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</Select>
        <Checkbox label="All day" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First day" name="from" type="date" required />
          <Input label="Last day" name="to" type="date" required />
          {!allDay && <><Input label="Start time" name="fromTime" type="time" required defaultValue="09:00" /><Input label="End time" name="toTime" type="time" required defaultValue="12:00" /></>}
        </div>
        <Input label="Reason (only your team sees this)" name="reason" maxLength={200} />
        {error && <Notice kind="error">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Save time off</Button>
      </form>
    </Dialog>
  );
}

function TimeOffRow({ item: t, who, timezone }: { item: Props["timeOff"][number]; who: string; timezone: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <p><strong>{who}</strong>, {formatWhen(t.start, timezone)} to {formatWhen(t.end, timezone)}{t.reason && `. ${t.reason}`}{error && <span className="block text-danger">{error}</span>}</p>
      <Button kind="quiet" busy={busy} onClick={() => run(async () => { await request(`/api/owner/time-off/${t.id}`, "DELETE"); router.refresh(); })}>Remove</Button>
    </li>
  );
}
