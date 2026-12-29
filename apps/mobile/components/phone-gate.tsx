import { formatPhone, toE164 } from "@rivbend/shared";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useAction } from "@/lib/use-load";
import { Button, Link, Muted, Notice } from "./ui";

/** Phone number, then the texted code. Whatever is behind it appears once they're in. */
export function PhoneGate({ title }: { title: string }) {
  const { signIn } = useSession();
  const colors = useColors();
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const { busy, error, setError, run } = useAction();
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = () => run(async () => {
    const number = toE164(phone);
    if (!number) return setError("Enter your full phone number, with area code.");
    const result = await api<{ testCode?: string }>("/auth/phone", "POST", { phone: number });
    setTestCode(result.testCode ?? null);
    setCode("");
    setSentTo(number);
    setWait(30);
  });
  const type = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setError(null);
    if (digits.length === 6) void run(async () => {
      try {
        await signIn("/auth/phone/verify", { phone: sentTo, code: digits });
      } catch (e) {
        setCode("");
        throw e;
      }
    });
  };
  const field = "h-16 rounded-2xl border border-line bg-shallow px-5 font-semibold text-ink";
  if (!sentTo) {
    return (
      <View className="gap-5">
        <Text accessibilityRole="header" className="text-4xl font-bold tracking-tight text-ink">{title}</Text>
        <View className="gap-2">
          <Text className="text-base font-semibold text-ink">Your phone number</Text>
          <TextInput accessibilityLabel="Your phone number" value={phone} onChangeText={(v) => { setPhone(formatPhone(v)); setError(null); }} onSubmitEditing={send} placeholder="(563) 555-0142" placeholderTextColor={colors.off} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" autoFocus className={`${field} text-2xl`} />
        </View>
        {error && <Notice kind="error">{error}</Notice>}
        <Button title="Text me a code" busy={busy} onPress={send} />
        <Text className="text-sm text-muted">No password needed. We'll send one text with a 6-digit code. Message and data rates may apply.</Text>
      </View>
    );
  }
  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text accessibilityRole="header" className="text-4xl font-bold tracking-tight text-ink">Enter your code</Text>
        <Muted>{testCode ? "For" : "We texted it to"} {formatPhone(sentTo)}</Muted>
      </View>
      {testCode && (
        <View className="flex-row items-center justify-between gap-4 rounded-2xl border border-brand px-5 py-2">
          <View><Text className="text-sm text-muted">Test site: texts are off</Text><Text className="text-xl font-bold tracking-widest text-ink">{testCode}</Text></View>
          <Link title="Use this code" onPress={() => type(testCode)} />
        </View>
      )}
      <TextInput accessibilityLabel="6-digit code" value={code} onChangeText={type} editable={!busy} placeholder="000000" placeholderTextColor={colors.off} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus className={`${field} text-center text-4xl tracking-widest`} />
      {error && <Notice kind="error">{error}</Notice>}
      {busy && <ActivityIndicator color={colors.brand} accessibilityLabel="Checking" />}
      <View className="flex-row flex-wrap justify-between">
        <Link title="Change number" onPress={() => { setSentTo(null); setError(null); }} />
        {wait > 0 ? <View className="min-h-11 justify-center"><Muted>New code in {wait}s</Muted></View> : <Link title="Send a new code" onPress={send} />}
      </View>
    </View>
  );
}

/** A round button with a symbol in it. */
export function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="h-12 w-12 items-center justify-center rounded-full bg-shallow active:bg-raised">{children}</Pressable>;
}
