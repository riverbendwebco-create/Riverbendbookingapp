import { useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const KINDS = {
  primary: ["bg-river", "text-white"],
  accent: ["bg-sand", "text-ink"],
  secondary: ["bg-white border border-field", "text-ink"],
  danger: ["bg-danger", "text-white"],
} as const;

export function Button({ title, onPress, kind = "primary", busy = false, disabled = false }: { title: string; onPress: () => void; kind?: keyof typeof KINDS; busy?: boolean; disabled?: boolean }) {
  const [box, label] = KINDS[kind];
  const off = busy || disabled;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress} className={`min-h-12 flex-row items-center justify-center gap-2 rounded-lg px-5 active:opacity-80 ${box} ${off ? "opacity-50" : ""}`}>
      {busy && <ActivityIndicator size="small" color={kind === "primary" || kind === "danger" ? "#fff" : "#13212c"} />}
      <Text className={`text-center text-base font-semibold ${label}`}>{title}</Text>
    </Pressable>
  );
}

export function Link({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} className="min-h-11 justify-center active:opacity-60">
      <Text className="text-base font-semibold text-river underline">{title}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-1">
      <Text className="text-base font-semibold text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#536471"
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        className={`rounded-lg border bg-white px-3 text-base text-ink ${input.multiline ? "min-h-24 py-3" : "h-12"} ${focused ? "border-current" : "border-field"}`}
        style={input.multiline ? { textAlignVertical: "top" } : undefined}
      />
      {hint && <Text className="text-sm text-muted">{hint}</Text>}
    </View>
  );
}

export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View className="min-h-12 flex-row items-center gap-4 py-2">
      <View className="flex-1">
        <Text className="text-base font-semibold text-ink">{label}</Text>
        {hint && <Text className="text-sm text-muted">{hint}</Text>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: "#2f76ad", false: "#cfdae2" }} thumbColor="#fff" />
    </View>
  );
}

const NOTICES = { info: ["bg-shallow", "text-ink"], ok: ["bg-[#e2f3ea]", "text-ok"], warn: ["bg-[#fdf3d7]", "text-[#5c4300]"], error: ["bg-[#fbe9e7]", "text-danger"] } as const;
export function Notice({ kind = "info", children }: { kind?: keyof typeof NOTICES; children: ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole={kind === "error" ? "alert" : undefined} className={`rounded-lg px-4 py-3 ${NOTICES[kind][0]}`}>
      <Text className={`text-base ${NOTICES[kind][1]}`}>{children}</Text>
    </View>
  );
}

export const Title = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" className="text-3xl font-bold tracking-tight text-ink">{children}</Text>;
export const Heading = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" className="text-xl font-bold text-ink">{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text className="text-base text-muted">{children}</Text>;

/** A scrolling page. `top` is for tabs, which have no header bar above them. */
export function Screen({ children, top = false, refreshing, onRefresh, footer }: { children: ReactNode; top?: boolean; refreshing?: boolean; onRefresh?: () => void; footer?: ReactNode }) {
  return (
    <SafeAreaView edges={top ? ["top", "left", "right"] : ["bottom", "left", "right"]} className="flex-1 bg-white">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={top ? 0 : 90} className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
          <View className="w-full max-w-2xl gap-5 self-center px-5 pb-10 pt-4">{children}</View>
        </ScrollView>
        {footer && <View className="border-t border-line bg-white px-5 py-3"><View className="w-full max-w-2xl self-center">{footer}</View></View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** While the first load runs, or if it failed. */
export function Waiting({ error, retry }: { error: string | null; retry: () => void }) {
  if (!error) return <View className="py-16"><ActivityIndicator size="large" color="#12395b" accessibilityLabel="Loading" /></View>;
  return <View className="gap-4 py-6"><Notice kind="error">{error}</Notice><Button kind="secondary" title="Try again" onPress={retry} /></View>;
}

export function List({ children }: { children: ReactNode }) {
  return <View className="border-t border-line">{children}</View>;
}

export function Choice({ title, detail, right, selected, onPress }: { title: string; detail?: string | null; right?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={[title, right, detail].filter(Boolean).join(", ")} onPress={onPress} className={`min-h-14 flex-row items-center gap-4 border-b border-line px-2 py-3 active:bg-shallow ${selected ? "bg-shallow" : ""}`}>
      <View className={`h-6 w-6 items-center justify-center rounded-full border-2 ${selected ? "border-river" : "border-field"}`}>{selected && <View className="h-3 w-3 rounded-full bg-river" />}</View>
      <View className="flex-1">
        <View className="flex-row justify-between gap-4"><Text className="flex-1 text-base font-semibold text-ink">{title}</Text>{right && <Text className="text-base font-semibold text-ink">{right}</Text>}</View>
        {detail && <Text className="text-base text-muted">{detail}</Text>}
      </View>
    </Pressable>
  );
}

export function LinkRow({ title, detail, right, onPress }: { title: string; detail?: string | null; right?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, right, detail].filter(Boolean).join(", ")} onPress={onPress} className="min-h-16 flex-row items-center gap-3 border-b border-line py-3 active:bg-shallow">
      <View className="flex-1"><Text className="text-lg font-semibold text-ink">{title}</Text>{detail && <Text className="text-base text-muted">{detail}</Text>}</View>
      {right && <Text className="text-right text-base text-ink">{right}</Text>}
      <Text className="text-2xl text-field">›</Text>
    </Pressable>
  );
}

export function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)} className={`min-h-11 justify-center rounded-full border px-4 ${o.value === value ? "border-river bg-river" : "border-field bg-white"}`}>
          <Text className={`text-base font-semibold ${o.value === value ? "text-white" : "text-ink"}`}>{o.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable accessibilityLabel="Close" onPress={onClose} className="absolute inset-0 bg-black/50" />
        <SafeAreaView edges={["bottom"]} className="max-h-[85%] rounded-t-2xl bg-white">
          <View className="flex-row items-center justify-between px-5 pt-4">
            <Text accessibilityRole="header" className="flex-1 text-xl font-bold text-ink">{title}</Text>
            <Link title="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled"><View className="gap-4 px-5 pb-6 pt-2">{children}</View></ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
