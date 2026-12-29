import { addDays, formatMoney, formatTime, formatWhen, localToUtc, utcToLocal, type AppointmentStatus } from "@rivbend/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { dayLabel, WeekPicker } from "@/components/when";
import { Button, Chips, Link, List, Muted, Notice, Screen, Sheet, Title, Toggle, Waiting } from "@/components/ui";
import { api } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";
import type { Dashboard, OwnerAppointment } from "@/lib/types";
import { useAction, useLoad } from "@/lib/use-load";

const STATUS: Record<AppointmentStatus, string> = { confirmed: "Booked", completed: "Done", no_show: "No-show", pending_payment: "Waiting for payment", canceled: "Canceled" };

export default function CalendarTab() {
  const { data, error, reload } = useDashboard();
  return data ? <Calendar d={data} reloadShop={reload} /> : <Screen top><Waiting error={error} retry={reload} /></Screen>;
}

function Calendar({ d, reloadShop }: { d: Dashboard; reloadShop: () => Promise<void> }) {
  const tz = d.business.timezone;
  const today = utcToLocal(new Date(), tz).date;
  const [from, setFrom] = useState(today);
  const [date, setDate] = useState(today);
  const [person, setPerson] = useState("all");
  const [viewing, setViewing] = useState<OwnerAppointment | null>(null);
  // Midnight can be skipped when clocks change, so fall back to 1:00.
  const startOf = (day: string) => (localToUtc(day, "00:00", tz) ?? localToUtc(day, "01:00", tz)!).toISOString();
  const { data, error, reload, refresh, refreshing } = useLoad<{ appointments: OwnerAppointment[] }>(`/owner/appointments?from=${startOf(date)}&to=${startOf(addDays(date, 1))}`);

  const all = (data?.appointments ?? []).filter((a) => person === "all" || a.staffId === person);
  const active = all.filter((a) => a.status !== "canceled");
  const canceled = all.filter((a) => a.status === "canceled");
  const total = active.filter((a) => a.status === "confirmed" || a.status === "completed").reduce((sum, a) => sum + a.priceCents, 0);
  const off = d.timeOff.filter((t) => t.start < startOf(addDays(date, 1)) && t.end > startOf(date));
  const several = d.role === "owner" && d.staff.length > 1;
  return (
    <Screen top refreshing={refreshing} onRefresh={() => { void reloadShop(); void refresh(); }} footer={<Button kind="accent" title="Add a booking" onPress={() => router.push({ pathname: "/owner/add-booking", params: { date } })} />}>
      <View>
        <Title>{date === today ? "Today" : dayLabel(date, { weekday: "long", month: "short", day: "numeric" })}</Title>
        <Muted>{data ? `${active.length} ${active.length === 1 ? "booking" : "bookings"}${total > 0 ? `, ${formatMoney(total)}` : ""}` : " "}</Muted>
      </View>
      {!d.business.bookingOpen && <Notice kind="warn">Online booking is off right now. You can still add bookings here.</Notice>}
      <WeekPicker from={from} value={date} onChange={setDate} onMove={(f) => { setFrom(f); setDate(f); }} />
      {date !== today && <Link title="Back to today" onPress={() => { setFrom(today); setDate(today); }} />}
      {several && <Chips label="Team member" value={person} onChange={setPerson} options={[{ value: "all", label: "Everyone" }, ...d.staff.filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.displayName }))]} />}
      {off.map((t) => <Notice key={t.id}>{t.staffId ? d.staff.find((p) => p.id === t.staffId)?.displayName : "Everyone"} off, {formatWhen(t.start, tz)} to {formatWhen(t.end, tz)}{t.reason ? `. ${t.reason}` : ""}</Notice>)}
      {error && <Notice kind="error">{error}</Notice>}
      {!data ? !error && <Waiting error={null} retry={reload} /> : active.length === 0 ? <Muted>No bookings this day.</Muted> : (
        <List>{active.map((a) => <Row key={a.id} a={a} tz={tz} who={several && person === "all"} onPress={() => setViewing(a)} />)}</List>
      )}
      {canceled.length > 0 && <View className="gap-1"><Muted>Canceled</Muted><List>{canceled.map((a) => <Row key={a.id} a={a} tz={tz} who={several && person === "all"} onPress={() => setViewing(a)} />)}</List></View>}
      {viewing && <Details a={viewing} tz={tz} onClose={() => setViewing(null)} onChanged={async () => { setViewing(null); await reload(); }} />}
    </Screen>
  );
}

function Row({ a, tz, who, onPress }: { a: OwnerAppointment; tz: string; who: boolean; onPress: () => void }) {
  const canceled = a.status === "canceled";
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-16 flex-row gap-4 border-b border-line py-3 active:bg-shallow">
      <View className="w-20"><Text className={`text-base font-bold ${canceled ? "text-muted line-through" : "text-ink"}`}>{formatTime(a.start, tz)}</Text><Text className="text-sm text-muted">{formatTime(a.end, tz)}</Text></View>
      <View className="flex-1">
        <Text className={`text-base font-bold ${canceled ? "text-muted" : "text-ink"}`}>{a.customerName}</Text>
        <Text className="text-base text-muted">{a.serviceName}{who ? ` with ${a.staffName}` : ""}</Text>
        {!["confirmed", "canceled"].includes(a.status) && <Text className={`text-sm font-semibold ${a.status === "completed" ? "text-ok" : "text-[#5c4300]"}`}>{STATUS[a.status]}</Text>}
      </View>
      <Text className="text-base text-ink">{formatMoney(a.priceCents)}</Text>
    </Pressable>
  );
}

function Details({ a, tz, onClose, onChanged }: { a: OwnerAppointment; tz: string; onClose: () => void; onChanged: () => Promise<void> }) {
  const [canceling, setCanceling] = useState(false);
  const [refund, setRefund] = useState(true);
  const { busy, error, run } = useAction();
  const paid = a.paidCents - a.refundedCents;
  const set = (status: "completed" | "no_show" | "canceled") => run(async () => { await api(`/owner/appointments/${a.id}`, "PATCH", { status, refund }); await onChanged(); });
  const facts: [string, string][] = [
    ["When", formatWhen(a.start, tz)],
    ["What", `${a.serviceName} with ${a.staffName}`],
    ["Price", `${formatMoney(a.priceCents)}${a.paidCents > 0 ? `, ${formatMoney(a.paidCents)} paid online` : ""}${a.refundedCents > 0 ? `, ${formatMoney(a.refundedCents)} refunded` : ""}`],
    ["Status", STATUS[a.status]],
    ...(a.notes ? [["Note", a.notes] as [string, string]] : []),
  ];
  return (
    <Sheet title={a.customerName} onClose={onClose}>
      <View className="gap-2">{facts.map(([k, v]) => <View key={k} className="flex-row gap-4"><Text className="w-16 text-base text-muted">{k}</Text><Text selectable className="flex-1 text-base text-ink">{v}</Text></View>)}</View>
      {(a.customerPhone || a.customerEmail) && (
        <View className="flex-row flex-wrap gap-3">
          {a.customerPhone && <Button kind="secondary" title="Call" onPress={() => Linking.openURL(`tel:${a.customerPhone!.replace(/[^\d+]/g, "")}`)} />}
          {a.customerPhone && <Button kind="secondary" title="Text" onPress={() => Linking.openURL(`sms:${a.customerPhone!.replace(/[^\d+]/g, "")}`)} />}
          {a.customerEmail && <Button kind="secondary" title="Email" onPress={() => Linking.openURL(`mailto:${a.customerEmail}`)} />}
        </View>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {canceling ? (
        <View className="gap-3">
          <Text className="text-base font-semibold text-ink">Cancel this booking?{a.customerEmail ? ` We'll email ${a.customerName}.` : ""}</Text>
          {paid > 0 && <Toggle label={`Refund ${formatMoney(paid)}`} value={refund} onChange={setRefund} />}
          <Button kind="danger" title="Yes, cancel it" busy={busy} onPress={() => set("canceled")} />
          <Button kind="secondary" title="Keep it" disabled={busy} onPress={() => setCanceling(false)} />
        </View>
      ) : (
        <View className="gap-3">
          {["confirmed", "no_show"].includes(a.status) && <Button title="Mark done" busy={busy} onPress={() => set("completed")} />}
          {["confirmed", "completed"].includes(a.status) && <Button kind="secondary" title="No-show" disabled={busy} onPress={() => set("no_show")} />}
          {["confirmed", "pending_payment"].includes(a.status) && <Button kind="secondary" title="Cancel booking" disabled={busy} onPress={() => setCanceling(true)} />}
        </View>
      )}
    </Sheet>
  );
}
