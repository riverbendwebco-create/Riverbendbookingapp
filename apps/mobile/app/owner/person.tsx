import { DAY_NAMES, formatDuration, formatMoney, parseMoney, type ScheduleInput } from "@rivbend/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { TimePicker } from "@/components/when";
import { Button, Field, Heading, Link, Muted, Notice, Screen, Toggle, Waiting } from "@/components/ui";
import { api } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";
import { dollars, wholeNumber } from "@/lib/numbers";
import type { Dashboard, OwnerStaff } from "@/lib/types";
import { useAction } from "@/lib/use-load";

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, reload } = useDashboard();
  const person = data?.staff.find((p) => p.id === id);
  return (
    <>
      <Stack.Screen options={{ title: person?.displayName ?? (id ? "Team member" : "Add a person") }} />
      {!data ? <Screen><Waiting error={error} retry={reload} /></Screen> : id && !person ? <Screen><Muted>That person isn't here anymore.</Muted></Screen> : <Form d={data} person={person} />}
    </>
  );
}

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const weekdays = (): ScheduleInput[] => [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime: "09:00", endTime: "17:00", isWorking: true }));
const clock = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const toMins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function Form({ d, person }: { d: Dashboard; person?: OwnerStaff }) {
  const [name, setName] = useState(person?.displayName ?? "");
  const [title, setTitle] = useState(person?.title ?? "");
  const [isActive, setActive] = useState(person?.isActive ?? true);
  const [shifts, setShifts] = useState<ScheduleInput[]>(person ? person.shifts.filter((s) => s.isWorking) : weekdays);
  // Empty price or time boxes mean "use the normal one".
  const [offers, setOffers] = useState<Record<string, { on: boolean; price: string; mins: string }>>(() =>
    Object.fromEntries(d.services.map((s) => {
      const o = person?.offers.find((x) => x.serviceId === s.id);
      return [s.id, { on: person ? !!o : s.isActive, price: dollars(o?.customPriceCents), mins: o?.customDurationMins ? String(o.customDurationMins) : "" }];
    })),
  );
  const { busy, error, setError, run } = useAction();

  const ofDay = (day: number) => shifts.filter((s) => s.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const replace = (day: number, next: ScheduleInput[]) => setShifts([...shifts.filter((s) => s.dayOfWeek !== day), ...next]);

  const save = () => {
    const list: OwnerStaff["offers"] = [];
    for (const s of d.services) {
      const o = offers[s.id]!;
      if (!o.on) continue;
      const customPriceCents = o.price.trim() ? parseMoney(o.price) : null;
      const customDurationMins = o.mins.trim() ? wholeNumber(o.mins) : null;
      if (o.price.trim() && customPriceCents === null) return setError(`Check the price for ${s.name}.`);
      if (o.mins.trim() && (customDurationMins === null || customDurationMins < 5)) return setError(`Check the minutes for ${s.name}.`);
      list.push({ serviceId: s.id, customPriceCents, customDurationMins });
    }
    const bad = WEEK.find((day) => { const rows = ofDay(day); return rows.some((s, i) => s.startTime >= s.endTime || (i > 0 && rows[i - 1]!.endTime > s.startTime)); });
    if (bad !== undefined) return setError(`Check the hours for ${DAY_NAMES[bad]}. Each one must end after it starts, without overlapping.`);
    const profile = { displayName: name, title, bio: person?.bio ?? null, avatarUrl: person?.avatarUrl ?? null, isActive, sortOrder: person?.sortOrder ?? d.staff.length };
    void run(async () => {
      const id = person?.id ?? (await api<{ id: string }>("/owner/staff", "POST", profile)).id;
      await api(`/owner/staff/${id}`, "PATCH", { profile, shifts, offers: list });
      router.back();
    });
  };

  return (
    <Screen footer={<View className="gap-3">{error && <Notice kind="error">{error}</Notice>}<Button title="Save" busy={busy} disabled={!name.trim()} onPress={save} /></View>}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={120} />
      <Field label="Title (optional)" value={title} onChangeText={setTitle} maxLength={120} />
      <Toggle label="Customers can book them" value={isActive} onChange={setActive} />

      <Heading>Hours</Heading>
      <View className="border-t border-line">
        {WEEK.map((day) => {
          const rows = ofDay(day);
          const last = rows.at(-1);
          const set = (i: number, patch: Partial<ScheduleInput>) => replace(day, rows.map((s, j) => (i === j ? { ...s, ...patch } : s)));
          return (
            <View key={day} className="gap-2 border-b border-line py-1">
              <Toggle label={DAY_NAMES[day]!} value={rows.length > 0} onChange={(on) => replace(day, on ? [{ dayOfWeek: day, startTime: "09:00", endTime: "17:00", isWorking: true }] : [])} />
              {rows.map((s, i) => (
                <View key={i} className="flex-row items-center gap-3">
                  <TimePicker label={`${DAY_NAMES[day]} start`} value={s.startTime} onChange={(startTime) => set(i, { startTime })} />
                  <Text className="text-base text-ink">to</Text>
                  <TimePicker label={`${DAY_NAMES[day]} end`} value={s.endTime} onChange={(endTime) => set(i, { endTime })} />
                  {i > 0 && <Link title="Remove" onPress={() => replace(day, rows.filter((_, j) => j !== i))} />}
                </View>
              ))}
              {last && rows.length < 4 && last.endTime < "22:00" && <Link title="Add a break" onPress={() => { const start = toMins(last.endTime) + 60; replace(day, [...rows, { dayOfWeek: day, startTime: clock(start), endTime: clock(Math.min(start + 120, 23 * 60 + 45)), isWorking: true }]); }} />}
            </View>
          );
        })}
      </View>

      <Heading>Services and prices</Heading>
      <Muted>Leave price or minutes empty to use the normal ones.</Muted>
      <View className="border-t border-line">
        {d.services.map((s) => {
          const o = offers[s.id]!;
          const set = (patch: Partial<typeof o>) => setOffers({ ...offers, [s.id]: { ...o, ...patch } });
          return (
            <View key={s.id} className="border-b border-line py-1">
              <Toggle label={s.name} hint={`${formatMoney(s.priceCents)}, ${formatDuration(s.durationMins)}`} value={o.on} onChange={(on) => set({ on })} />
              {o.on && (
                <View className="flex-row gap-4 pb-3">
                  <View className="flex-1"><Field label="Price ($)" accessibilityLabel={`${s.name} price`} value={o.price} onChangeText={(price) => set({ price })} keyboardType="decimal-pad" placeholder={dollars(s.priceCents)} /></View>
                  <View className="flex-1"><Field label="Minutes" accessibilityLabel={`${s.name} minutes`} value={o.mins} onChangeText={(mins) => set({ mins })} keyboardType="number-pad" placeholder={String(s.durationMins)} /></View>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
