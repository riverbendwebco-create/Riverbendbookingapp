import { addDays, formatClock } from "@rivbend/shared";
import { useState } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "./ui";

export const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${date}T12:00:00Z`));

/** Seven days at a time. Days in `closed` can't be picked. */
export function WeekPicker({ from, value, min, closed = [], onChange, onMove }: { from: string; value: string | null; min?: string; closed?: string[]; onChange: (date: string) => void; onMove: (from: string) => void }) {
  const canGoBack = !min || from > min;
  const back = addDays(from, -7);
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Step label="Earlier days" symbol="‹" disabled={!canGoBack} onPress={() => onMove(min && back < min ? min : back)} />
        <Text className="text-base font-semibold text-ink">{dayLabel(value ?? from, { month: "long", year: "numeric" })}</Text>
        <Step label="Later days" symbol="›" onPress={() => onMove(addDays(from, 7))} />
      </View>
      <View className="flex-row gap-1">
        {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
          const off = closed.includes(d);
          const on = d === value && !off;
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} accessibilityLabel={dayLabel(d, { weekday: "long", month: "long", day: "numeric" })} disabled={off} onPress={() => onChange(d)} className={`min-h-14 flex-1 items-center justify-center rounded-lg ${on ? "bg-brand" : "active:bg-shallow"}`}>
              <Text className={`text-sm ${on ? "text-onbrand" : off ? "text-field" : "text-muted"}`}>{dayLabel(d, { weekday: "short" })}</Text>
              <Text className={`text-lg font-bold ${on ? "text-onbrand" : off ? "text-field" : "text-ink"}`}>{Number(d.slice(8))}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
function Step({ label, symbol, disabled, onPress }: { label: string; symbol: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className={`h-11 w-12 items-center justify-center rounded-lg border border-line active:bg-shallow ${disabled ? "opacity-30" : ""}`}>
      <Text className="text-2xl leading-7 text-ink">{symbol}</Text>
    </Pressable>
  );
}

const ROW = 52;
/** A clock time in 15-minute steps, kept as "HH:MM". */
export function TimePicker({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const [open, setOpen] = useState(false);
  const all = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
  const times = all.includes(value) ? all : [...all, value].sort();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${formatClock(value)}`} onPress={() => setOpen(true)} className="min-h-12 min-w-28 items-center justify-center rounded-lg border border-field bg-page px-3 active:bg-shallow">
        <Text className="text-base text-ink">{formatClock(value)}</Text>
      </Pressable>
      {open && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <View className="flex-1 justify-end">
            <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} className="absolute inset-0 bg-black/50" />
            <SafeAreaView edges={["bottom"]} className="h-96 rounded-t-2xl bg-page">
              <View className="flex-row items-center justify-between border-b border-line px-5 py-1"><Text className="text-lg font-bold text-ink">{label}</Text><Link title="Close" onPress={() => setOpen(false)} /></View>
              <FlatList
                data={times}
                keyExtractor={(t) => t}
                getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
                initialScrollIndex={Math.max(0, times.indexOf(value) - 2)}
                renderItem={({ item }) => (
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }} onPress={() => { onChange(item); setOpen(false); }} style={{ height: ROW }} className={`justify-center px-5 active:bg-shallow ${item === value ? "bg-shallow" : ""}`}>
                    <Text className={`text-lg text-ink ${item === value ? "font-bold" : ""}`}>{formatClock(item)}</Text>
                  </Pressable>
                )}
              />
            </SafeAreaView>
          </View>
        </Modal>
      )}
    </>
  );
}
