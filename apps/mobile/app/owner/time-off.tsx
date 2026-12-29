import { addDays, localToUtc, utcToLocal } from "@rivbend/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { TimePicker, WeekPicker } from "@/components/when";
import { Button, Chips, Field, Notice, Screen, Toggle, Waiting } from "@/components/ui";
import { api } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";
import type { Dashboard } from "@/lib/types";
import { useAction } from "@/lib/use-load";

export default function TimeOffScreen() {
  const { data, error, reload } = useDashboard();
  return data ? <Form d={data} /> : <Screen><Waiting error={error} retry={reload} /></Screen>;
}

function Form({ d }: { d: Dashboard }) {
  const tz = d.business.timezone;
  const today = utcToLocal(new Date(), tz).date;
  const [who, setWho] = useState("all");
  const [from, setFrom] = useState(today);
  const [date, setDate] = useState(today);
  const [allDay, setAllDay] = useState(true);
  const [days, setDays] = useState("1");
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("17:00");
  const [reason, setReason] = useState("");
  const [clashes, setClashes] = useState<number | null>(null);
  const { busy, error, setError, run } = useAction();

  const save = () => {
    const count = Number(days);
    if (allDay && !(Number.isInteger(count) && count >= 1 && count <= 365)) return setError("Enter how many days, from 1 to 365.");
    const midnight = (day: string) => localToUtc(day, "00:00", tz) ?? localToUtc(day, "01:00", tz);
    const a = allDay ? midnight(date) : localToUtc(date, start, tz);
    const b = allDay ? midnight(addDays(date, count)) : localToUtc(date, end, tz);
    if (!a || !b || a >= b) return setError("The end must be after the start.");
    void run(async () => {
      const { existingBookings } = await api<{ existingBookings: number }>("/owner/time-off", "POST", { staffId: who === "all" ? null : who, start: a.toISOString(), end: b.toISOString(), reason });
      if (existingBookings > 0) setClashes(existingBookings);
      else router.back();
    });
  };
  if (clashes !== null) {
    return (
      <Screen>
        <Notice kind="warn">Time off is saved, but {clashes === 1 ? "1 booking is" : `${clashes} bookings are`} already in that time. Call or cancel from the calendar.</Notice>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Chips label="Who" value={who} onChange={setWho} options={[{ value: "all", label: "Everyone" }, ...d.staff.map((p) => ({ value: p.id, label: p.displayName }))]} />
      <WeekPicker from={from} min={today} value={date} onChange={setDate} onMove={(f) => { setFrom(f); setDate(f); }} />
      <Toggle label="All day" value={allDay} onChange={setAllDay} />
      {allDay ? <Field label="How many days" value={days} onChangeText={setDays} keyboardType="number-pad" /> : (
        <View className="flex-row items-center gap-3"><TimePicker label="Start" value={start} onChange={setStart} /><Text className="text-base text-ink">to</Text><TimePicker label="End" value={end} onChange={setEnd} /></View>
      )}
      <Field label="Reason (optional)" value={reason} onChangeText={setReason} maxLength={200} hint="Only your team sees this" />
      {error && <Notice kind="error">{error}</Notice>}
      <Button title="Save time off" busy={busy} onPress={save} />
    </Screen>
  );
}
