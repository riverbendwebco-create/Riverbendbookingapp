"use client";
import { formatDuration, formatMoney, parseMoney } from "@rivbend/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Checkbox, Dialog, Input, Notice, PageTitle, Textarea } from "@/components/ui";
import { request, RequestError } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import type { Dashboard } from "@/lib/server/businesses";

type Service = Dashboard["services"][number];
const dollars = (cents: number | null | undefined) => (cents == null ? "" : (cents / 100).toFixed(2));

export function Services({ services }: { services: Service[] }) {
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  return (
    <>
      <PageTitle title="Services" action={<Button kind="accent" onClick={() => setEditing("new")}>Add a service</Button>}>What customers can book. Each person can have their own price and time under Team and hours.</PageTitle>
      <ul className="divide-y divide-line border-y border-line">
        {services.map((s) => (
          <li key={s.id} className={`flex flex-wrap items-center gap-x-6 gap-y-1 py-4 ${s.isActive ? "" : "text-muted"}`}>
            <div className="min-w-0 grow basis-60">
              <h2 className="text-lg font-bold">{s.name}{!s.isActive && " (hidden)"}</h2>
              {s.description && <p className="text-muted">{s.description}</p>}
            </div>
            <p className="grow basis-40 sm:grow-0 sm:basis-48">{formatMoney(s.priceCents)}, {formatDuration(s.durationMins)}{s.depositCents ? <span className="block text-sm text-muted">{formatMoney(s.depositCents)} deposit</span> : null}</p>
            <Button kind="secondary" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>Edit</Button>
          </li>
        ))}
        {services.length === 0 && <li className="py-6 text-muted">No services yet. Add your first one to open your booking page.</li>}
      </ul>
      {editing && <Editor service={editing === "new" ? null : editing} count={services.length} onClose={() => setEditing(null)} />}
    </>
  );
}

function Editor({ service: s, count, onClose }: { service: Service | null; count: number; onClose: () => void }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const money = (text: string, label: string) => {
    const cents = parseMoney(text);
    if (cents === null) throw new RequestError(`Enter the ${label} as an amount like 45 or 45.50.`, "money");
    return cents;
  };
  return (
    <Dialog title={s ? "Edit service" : "Add a service"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        void run(async () => {
          await request(s ? `/api/owner/services/${s.id}` : "/api/owner/services", s ? "PUT" : "POST", {
            name: f.name, description: f.description, priceCents: money(f.price!, "price"), depositCents: f.deposit ? money(f.deposit, "deposit") : null,
            durationMins: Number(f.duration), bufferAfterMins: Number(f.buffer), isActive: s ? f.isActive === "on" : true, sortOrder: s?.sortOrder ?? count,
          });
          router.refresh();
          onClose();
        });
      }}>
        <Input label="Name" name="name" required maxLength={120} defaultValue={s?.name} />
        <Textarea label="Description (optional)" name="description" maxLength={2000} defaultValue={s?.description ?? ""} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Price ($)" name="price" inputMode="decimal" required defaultValue={dollars(s?.priceCents)} />
          <Input label="Deposit ($, optional)" name="deposit" inputMode="decimal" defaultValue={dollars(s?.depositCents)} hint="Needs Square" />
          <Input label="Minutes" name="duration" type="number" min={5} max={1440} required defaultValue={s?.durationMins ?? 30} />
          <Input label="Cleanup after (minutes)" name="buffer" type="number" min={0} max={480} required defaultValue={s?.bufferAfterMins ?? 0} />
        </div>
        {s && <Checkbox label="Customers can book this" name="isActive" defaultChecked={s.isActive} hint="Turn off to hide it. Existing bookings stay." />}
        {error && <Notice kind="error">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Save service</Button>
      </form>
    </Dialog>
  );
}
