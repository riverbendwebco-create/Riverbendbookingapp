import Ionicons from "@expo/vector-icons/Ionicons";
import { addDays, addMonths, BOOKING_HORIZON_DAYS, byPartOfDay, formatDate, formatTime, monthSquares, startOfMonth, type CalendarDay } from "@rivbend/shared";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useColors } from "@/lib/theme";
import { Button, Link, Muted, Notice } from "./ui";

interface Props {
  today: string;
  timeZone: string;
  month: string;
  days: CalendarDay[] | null;
  date: string | null;
  start: string | null;
  error: string | null;
  onMonth: (first: string) => void;
  onDate: (date: string) => void;
  onStart: (start: string) => void;
  onRetry: () => void;
}

/** A month calendar, then every time that day. Taken times stay visible but can't be picked. The website has the same one. */
export function WhenPicker({ today, timeZone, month, days, date, start, error, onMonth, onDate, onStart, onRetry }: Props) {
  const colors = useColors();
  const byDate = new Map(days?.map((d) => [d.date, d]));
  const day = date ? byDate.get(date) : undefined;
  const last = startOfMonth(addDays(today, BOOKING_HORIZON_DAYS));
  const nothingOpen = days && !days.some((d) => d.slots.some((s) => s.open));
  const openCount = day?.slots.filter((s) => s.open).length ?? 0;
  const arrow = (label: string, icon: "chevron-back" | "chevron-forward", off: boolean, months: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={() => onMonth(addMonths(month, months))} className={`h-12 w-12 items-center justify-center rounded-full ${off ? "" : "bg-raised active:opacity-70"}`}>
      <Ionicons name={icon} size={22} color={off ? colors.off : colors.ink} />
    </Pressable>
  );
  const squares = monthSquares(month, today);
  const weeks = Array.from({ length: Math.ceil(squares.length / 7) }, (_, w) => Array.from({ length: 7 }, (_, i) => squares[w * 7 + i] ?? null));
  return (
    <View className="gap-7">
      <View className="rounded-3xl bg-shallow p-3">
        <View className="mb-1 flex-row items-center justify-between">
          {arrow("Earlier month", "chevron-back", month <= startOfMonth(today), -1)}
          <Text accessibilityRole="header" className="text-xl font-bold text-ink">{formatDate(month, { month: "long", year: "numeric" })}</Text>
          {arrow("Later month", "chevron-forward", month >= last, 1)}
        </View>
        <View className="flex-row" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <Text key={d} className="flex-1 py-2 text-center text-sm font-semibold text-muted">{d}</Text>)}
        </View>
        {weeks.map((week, w) => (
          <View key={w} className="flex-row">
            {week.map((d, i) => {
              if (!d) return <View key={i} className="flex-1" />;
              const slots = byDate.get(d)?.slots ?? [];
              const open = slots.some((s) => s.open);
              const picked = d === date;
              const note = d < today ? "past" : !days ? "loading" : open ? "times open" : slots.length ? "fully booked" : "closed";
              return (
                <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: picked, disabled: slots.length === 0 }} accessibilityLabel={`${formatDate(d, { weekday: "long", month: "long", day: "numeric" })}, ${note}`} disabled={slots.length === 0} onPress={() => onDate(d)} className="h-12 flex-1 items-center justify-center">
                  <View className={`h-11 w-11 items-center justify-center rounded-full ${picked ? "bg-brand" : ""}`}>
                    <Text className={`text-lg ${picked ? "font-bold text-onbrand" : open ? "font-bold text-ink" : "text-off"}`}>{Number(d.slice(8))}</Text>
                    {open && !picked && <View className="absolute bottom-0.5 h-1.5 w-1.5 rounded-full bg-brand" />}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {error ? <View className="gap-3"><Notice kind="error">{error}</Notice><Button kind="secondary" title="Try again" onPress={onRetry} /></View>
        : !days ? <ActivityIndicator size="large" color={colors.brand} accessibilityLabel="Finding open times" />
        : !day ? <View><Text className="text-lg text-ink">{nothingOpen ? "Nothing is open this month." : "Choose a day to see its times."}</Text>{nothingOpen && month < last && <Link title={`Look at ${formatDate(addMonths(month, 1), { month: "long" })}`} onPress={() => onMonth(addMonths(month, 1))} />}</View>
        : (
          <View className="gap-6">
            <View>
              <Text accessibilityRole="header" className="text-xl font-bold text-ink">{formatDate(day.date, { weekday: "long", month: "long", day: "numeric" })}</Text>
              <Muted>{openCount === 0 ? "Fully booked. Please choose another day." : `${openCount} ${openCount === 1 ? "time" : "times"} open`}</Muted>
            </View>
            {byPartOfDay(day.slots).map((part) => (
              <View key={part.name} className="gap-2">
                <Text className="text-base font-semibold text-muted">{part.name}</Text>
                <View className="flex-row flex-wrap gap-2">
                  {part.slots.map((s) => {
                    const picked = s.start === start;
                    return (
                      <Pressable key={s.start} accessibilityRole="button" accessibilityState={{ selected: picked, disabled: !s.open }} disabled={!s.open} onPress={() => onStart(s.start)} className={`h-16 w-[31.5%] items-center justify-center rounded-2xl ${!s.open ? "border border-line" : picked ? "bg-brand" : "bg-raised active:opacity-70"}`}>
                        <Text className={!s.open ? "text-base text-off line-through" : `text-lg font-bold ${picked ? "text-onbrand" : "text-ink"}`}>{formatTime(s.start, timeZone)}</Text>
                        {!s.open && <Text className="text-xs text-off">Not available</Text>}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
    </View>
  );
}
