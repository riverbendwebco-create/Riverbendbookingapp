"use client";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@rivbend/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TimezoneSelect } from "@/components/timezone-select";
import { Button, Input, Notice, Select } from "@/components/ui";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import type { Dashboard } from "@/lib/server/businesses";

export function SettingsForm({ business: b }: { business: Dashboard["business"] }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [timezone, setTimezone] = useState(b.timezone);
  const { busy, error, run } = useAction();
  return (
    <form className="space-y-5" onChange={() => setSaved(false)} onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget));
      void run(async () => {
        await request("/api/owner/business", "PATCH", { ...f, timezone, bookingLeadTimeMins: Number(f.bookingLeadTimeMins), cancellationWindowHours: Number(f.cancellationWindowHours) });
        setSaved(true);
        router.refresh();
      });
    }}>
      <Input label="Business name" name="businessName" required maxLength={120} defaultValue={b.businessName} />
      <Input label="Booking link" name="slug" required defaultValue={b.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" hint="Changing this breaks links and buttons you've already shared." />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="Type of business" name="category" defaultValue={b.category}>{BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</Select>
        <TimezoneSelect value={timezone} onChange={(e) => setTimezone(e.target.value)} />
        <Input label="Phone" name="phone" type="tel" defaultValue={b.phone ?? ""} />
        <Input label="Email for booking alerts" name="email" type="email" defaultValue={b.email ?? ""} />
      </div>
      <Input label="Street address" name="address" maxLength={200} defaultValue={b.address ?? ""} />
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr_1fr]">
        <Input label="City" name="city" defaultValue={b.city ?? ""} />
        <Input label="State" name="state" defaultValue={b.state ?? ""} />
        <Input label="ZIP" name="zip" defaultValue={b.zip ?? ""} />
      </div>
      <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
        <Input label="Logo link (optional)" name="logoUrl" type="url" placeholder="https://" defaultValue={b.logoUrl ?? ""} />
        <label className="font-semibold">Color<input type="color" name="primaryColor" defaultValue={b.primaryColor} className="mt-1 block h-11 w-24 rounded-lg border border-[#8497a5] p-1" /></label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="Shortest notice for a booking" name="bookingLeadTimeMins" defaultValue={b.bookingLeadTimeMins}>
          {withCurrent([[0, "None"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [720, "12 hours"], [1440, "1 day"], [2880, "2 days"]], b.bookingLeadTimeMins, "minutes")}
        </Select>
        <Select label="Customers can cancel until" name="cancellationWindowHours" defaultValue={b.cancellationWindowHours}>
          {withCurrent([[0, "It starts"], [2, "2 hours before"], [12, "12 hours before"], [24, "24 hours before"], [48, "48 hours before"], [72, "72 hours before"]], b.cancellationWindowHours, "hours before")}
        </Select>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {saved && <Notice kind="ok">Saved.</Notice>}
      <Button type="submit" busy={busy}>Save settings</Button>
    </form>
  );
}

function withCurrent(options: [number, string][], current: number, unit: string) {
  const all = options.some(([v]) => v === current) ? options : [...options, [current, `${current} ${unit}`] as [number, string]].sort((a, b) => a[0] - b[0]);
  return all.map(([v, label]) => <option key={v} value={v}>{label}</option>);
}
