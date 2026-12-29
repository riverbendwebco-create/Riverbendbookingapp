import { formatDuration, formatMoney, localToUtc, utcToLocal } from "@rivbend/shared";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { TimePicker, WeekPicker } from "@/components/when";
import { Button, Chips, Choice, Field, List, Muted, Notice, Screen, Waiting } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";
import { useSession } from "@/lib/session";
import type { Dashboard } from "@/lib/types";
import { useAction } from "@/lib/use-load";

export default function AddBooking() {
  const { data, error, reload } = useDashboard();
  return data ? <Form d={data} /> : <Screen><Waiting error={error} retry={reload} /></Screen>;
}

/** The next quarter hour, so a walk-in is one tap away. */
function soon(tz: string): string {
  const next = new Date(Math.ceil(Date.now() / 900_000) * 900_000);
  return utcToLocal(next, tz).time;
}

function Form({ d }: { d: Dashboard }) {
  const tz = d.business.timezone;
  const { me } = useSession();
  const { date: initial } = useLocalSearchParams<{ date?: string }>();
  const today = utcToLocal(new Date(), tz).date;
  const people = d.staff.filter((p) => p.isActive && (d.role === "owner" || p.id === me?.membership?.staffId));
  const [staffId, setStaffId] = useState((people.find((p) => p.id === me?.membership?.staffId) ?? people[0])?.id ?? "");
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [from, setFrom] = useState(initial ?? today);
  const [date, setDate] = useState(initial ?? today);
  const [time, setTime] = useState(!initial || initial === today ? soon(tz) : "09:00");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const id = useRef(randomUUID());
  const { busy, error, setError, run } = useAction();

  const person = people.find((p) => p.id === staffId);
  const offers = d.services.filter((s) => s.isActive).flatMap((s) => {
    const offer = person?.offers.find((o) => o.serviceId === s.id);
    return offer ? [{ id: s.id, name: s.name, price: offer.customPriceCents ?? s.priceCents, mins: offer.customDurationMins ?? s.durationMins }] : [];
  });
  if (!person) return <Screen><Muted>There's nobody to book yet. Add a team member first.</Muted></Screen>;

  const submit = () => {
    const start = localToUtc(date, time, tz);
    if (!start) return setError("That time is skipped when the clocks change. Choose another.");
    void run(async () => {
      try {
        await api("/owner/appointments", "POST", { bookingId: id.current, staffId, serviceId, start: start.toISOString(), customerName: name, customerPhone: phone, customerEmail: email, notes });
      } catch (e) {
        // A refused booking was never saved, so the corrected one needs its own id.
        if (e instanceof ApiError && e.status !== 0) id.current = randomUUID();
        throw e;
      }
      router.back();
    });
  };
  return (
    <Screen>
      {people.length > 1 && <Chips label="Who" value={staffId} onChange={(v) => { setStaffId(v); setServiceId(null); }} options={people.map((p) => ({ value: p.id, label: p.displayName }))} />}
      {offers.length === 0 ? <Muted>{person.displayName} has no services yet.</Muted> : <List>{offers.map((s) => <Choice key={s.id} title={s.name} right={formatMoney(s.price)} detail={formatDuration(s.mins)} selected={s.id === serviceId} onPress={() => setServiceId(s.id)} />)}</List>}
      <WeekPicker from={from} value={date} onChange={setDate} onMove={(f) => { setFrom(f); setDate(f); }} />
      <View className="flex-row items-center gap-4"><Text className="text-base font-semibold text-ink">Time</Text><TimePicker label="Time" value={time} onChange={setTime} /></View>
      <Field label="Customer name" value={name} onChangeText={setName} maxLength={120} />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} hint="Sends a confirmation" />
      <Field label="Note (optional)" value={notes} onChangeText={setNotes} multiline maxLength={1000} />
      <Muted>You can book outside normal hours. Rivbend still stops double bookings.</Muted>
      {error && <Notice kind="error">{error}</Notice>}
      <Button title="Add booking" busy={busy} disabled={!serviceId || !name.trim()} onPress={submit} />
    </Screen>
  );
}
