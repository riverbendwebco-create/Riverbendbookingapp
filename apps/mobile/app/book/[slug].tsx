import Ionicons from "@expo/vector-icons/Ionicons";
import { formatDuration, formatMoney, formatPhone, formatWhen, startOfMonth, utcToLocal, type CalendarDay, type PaymentChoice } from "@rivbend/shared";
import { randomUUID } from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Linking, Pressable, Text, View } from "react-native";
import { PhoneGate, RoundButton } from "@/components/phone-gate";
import { Tile } from "@/components/tile";
import { Button, Choice, Field, List, Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import { WhenPicker } from "@/components/when-picker";
import { api, ApiError, messageOf } from "@/lib/api";
import { registerForPush } from "@/lib/push";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";
import type { MyBooking, PublicBusiness } from "@/lib/types";
import { useAction, useLoad } from "@/lib/use-load";

type Step = "service" | "who" | "time" | "confirm";
const TITLES: Record<Step, string> = { service: "What would you like?", who: "Who would you like?", time: "Pick a day and time", confirm: "Confirm your booking" };
const range = (prices: number[]) => {
  const low = Math.min(...prices);
  return Math.max(...prices) === low ? formatMoney(low) : `from ${formatMoney(low)}`;
};
const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));

export default function Book() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug).toLowerCase();
  const { me } = useSession();
  const colors = useColors();
  const { data, error, reload } = useLoad<PublicBusiness>(`/public/businesses/${encodeURIComponent(slug)}`);
  if (data && me) return <Flow key={slug} b={data} />;
  return (
    <Screen top>
      <RoundButton label="Back" onPress={leave}><Ionicons name="chevron-back" size={24} color={colors.ink} /></RoundButton>
      {data ? <PhoneGate title={`Book at ${data.businessName}`} /> : <Waiting error={error} retry={reload} />}
    </Screen>
  );
}

/** One question per screen, like the website: service, person, day and time, then confirm. */
function Flow({ b }: { b: PublicBusiness }) {
  const { me, refreshMe } = useSession();
  const colors = useColors();
  const today = utcToLocal(new Date(), b.timezone).date;
  const [path, setPath] = useState<Step[]>(["service"]);
  const step = path.at(-1)!;
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | "any" | null>(null);
  const [month, setMonth] = useState(startOfMonth(today));
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [taken, setTaken] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentChoice>("none");
  const [name, setName] = useState(me?.fullName ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [phone, setPhone] = useState(me?.phone ?? "");
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState<"booked" | "paying" | null>(null);
  const [payLink, setPayLink] = useState<string | null>(null);
  // The same id is sent again on a retry, so a lost reply never books twice.
  const bookingId = useRef("");
  const asked = useRef(0);
  const { busy, error, setError, run } = useAction();

  const service = b.services.find((s) => s.id === serviceId);
  const offer = service?.staff.find((p) => p.id === staffId);
  const person = offer && b.staff.find((p) => p.id === offer.id);
  const price = offer?.priceCents ?? (service ? Math.min(...service.staff.map((p) => p.priceCents)) : 0);
  const deposit = Math.min(service?.depositCents ?? 0, price);
  const steps: Step[] = service?.staff.length === 1 ? ["service", "time", "confirm"] : ["service", "who", "time", "confirm"];
  const go = (next: Step) => setPath((p) => [...p, next]);
  const inside = path.length > 1 && !done;
  const back = useCallback(() => (inside ? setPath((p) => p.slice(0, -1)) : leave()), [inside]);
  // Android's Back button moves back one step instead of leaving.
  useEffect(() => {
    if (!inside) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { back(); return true; });
    return () => listener.remove();
  }, [inside, back]);

  const load = useCallback(async () => {
    if (!serviceId || !staffId) return;
    const mine = ++asked.current;
    setDays(null);
    setSlotError(null);
    const from = month < today ? today : month;
    const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() - Number(from.slice(8)) + 1;
    try {
      const who = staffId === "any" ? "" : `&staffId=${staffId}`;
      const result = await api<{ days: CalendarDay[] }>(`/public/businesses/${b.slug}/slots?serviceId=${serviceId}&from=${from}&days=${count}${who}`);
      if (mine !== asked.current) return;
      setDays(result.days);
      setDate((was) => (result.days.some((d) => d.date === was && d.slots.length > 0) ? was : (result.days.find((d) => d.slots.some((s) => s.open))?.date ?? null)));
    } catch (e) {
      if (mine === asked.current) setSlotError(messageOf(e));
    }
  }, [b.slug, serviceId, staffId, month, today]);
  useEffect(() => void load(), [load]);

  const edit = (set: (v: string) => void) => (v: string) => { bookingId.current = ""; set(v); };
  const clearTime = () => { setStart(null); setDate(null); setTaken(false); setMonth(startOfMonth(today)); };
  const chooseService = (id: string) => {
    const next = b.services.find((s) => s.id === id)!;
    setServiceId(id);
    clearTime();
    setPayment(b.depositRequired && next.depositCents ? "deposit" : "none");
    setStaffId(next.staff.length === 1 ? next.staff[0]!.id : null);
    go(next.staff.length === 1 ? "time" : "who");
  };
  const chooseStaff = (id: string) => { if (id !== staffId) { setStaffId(id); clearTime(); } go("time"); };

  /** The payment page lives on the web, so ask Rivbend what happened after it closes. */
  const pay = async (payUrl: string) => {
    await WebBrowser.openBrowserAsync(payUrl);
    const { bookings } = await api<{ bookings: MyBooking[] }>("/users/me/bookings");
    setDone(bookings.some((x) => x.id === bookingId.current && x.status === "confirmed") ? "booked" : "paying");
  };
  const submit = () =>
    run(async () => {
      bookingId.current ||= randomUUID();
      try {
        const result = await api<{ payUrl?: string }>(`/public/businesses/${b.slug}/bookings`, "POST", {
          bookingId: bookingId.current, serviceId, staffId: staffId === "any" ? null : staffId, start,
          customerName: name, customerEmail: email, customerPhone: phone, notes, payment,
        });
        setPayLink(result.payUrl ?? null);
        if (result.payUrl) await pay(result.payUrl);
        else setDone("booked");
        if (!me?.fullName) void refreshMe().catch(() => {});
        void registerForPush(true);
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "slot_taken") throw e;
        bookingId.current = "";
        setStart(null);
        setTaken(true);
        setPath((p) => p.slice(0, -1));
        void load();
      }
    });

  const header = (
    <View className="flex-row items-center gap-3">
      {!done && <RoundButton label="Back" onPress={back}><Ionicons name="chevron-back" size={24} color={colors.ink} /></RoundButton>}
      <Tile name={b.businessName} src={b.logoUrl} color={b.primaryColor} size={44} />
      <View className="flex-1"><Text numberOfLines={1} className="text-base font-bold text-ink">{b.businessName}</Text><Text numberOfLines={1} className="text-sm text-muted">{[b.address, b.city].filter(Boolean).join(", ")}</Text></View>
      {b.phone && <RoundButton label={`Call ${b.phone}`} onPress={() => Linking.openURL(`tel:${b.phone!.replace(/[^\d+]/g, "")}`)}><Ionicons name="call-outline" size={22} color={colors.brand} /></RoundButton>}
    </View>
  );
  if (!b.bookingOpen || b.services.length === 0) return <Screen top>{header}<Text className="text-xl text-ink">{b.businessName} isn't taking online bookings right now.</Text></Screen>;
  if (done) {
    return (
      <Screen top>
        {header}
        <Ionicons name={done === "booked" ? "checkmark-circle" : "time"} size={88} color={colors.brand} />
        <Title>{done === "booked" ? "You're booked" : "Your time isn't booked yet"}</Title>
        <View><Text className="text-2xl font-bold text-brand">{formatWhen(start!, b.timezone)}</Text><Text className="text-lg text-ink">{service!.name}{person ? ` with ${person.displayName}` : ""}</Text></View>
        {done === "paying" && <Muted>We're holding it for a few minutes while you pay.</Muted>}
        {error && <Notice kind="error">{error}</Notice>}
        {done === "paying" && <Button title="Go to payment" busy={busy} onPress={() => run(() => pay(payLink!))} />}
        {done === "booked" && <Button title="See my bookings" onPress={() => { if (router.canDismiss()) router.dismissAll(); router.navigate("/bookings"); }} />}
      </Screen>
    );
  }

  const at = steps.indexOf(step);
  const page = (children: ReactNode, footer?: ReactNode) => (
    <Screen key={step} top footer={footer}>
      {/* Swiping back would leave the whole booking, so past the first step use the Back button. */}
      <Stack.Screen options={{ gestureEnabled: !inside }} />
      {header}
      <View accessible accessibilityLabel={`Step ${at + 1} of ${steps.length}`} className="flex-row gap-1.5">{steps.map((s, i) => <View key={s} className={`h-1 flex-1 rounded-full ${i <= at ? "bg-brand" : "bg-raised"}`} />)}</View>
      <Title>{TITLES[step]}</Title>
      {children}
    </Screen>
  );
  if (step === "who" && service) {
    return page(
      <View className="gap-3">
        <Card title="First available" detail="See everyone's open times" right={range(service.staff.map((p) => p.priceCents))} onPress={() => chooseStaff("any")} icon={<View className="h-14 w-14 items-center justify-center rounded-full bg-brand"><Ionicons name="time-outline" size={28} color={colors.onbrand} /></View>} />
        {service.staff.map((o) => {
          const p = b.staff.find((x) => x.id === o.id)!;
          return <Card key={o.id} title={p.displayName} detail={[p.title, formatDuration(o.durationMins)].filter(Boolean).join(", ")} right={formatMoney(o.priceCents)} onPress={() => chooseStaff(o.id)} icon={<Tile round name={p.displayName} src={p.avatarUrl} />} />;
        })}
      </View>,
    );
  }
  if (step === "time" && service && staffId) {
    return page(
      <>
        {taken && <Notice kind="error">Someone just booked that time. Please choose another.</Notice>}
        <WhenPicker
          today={today} timeZone={b.timezone} month={month} days={days} date={date} start={start} error={slotError} onRetry={load}
          onMonth={(m) => { setMonth(m); setStart(null); setDate(null); }}
          onDate={(d) => { setDate(d); setStart(null); }}
          onStart={(s) => { setStart(s); setTaken(false); setError(null); bookingId.current = ""; }}
        />
      </>,
      start && (
        <View className="flex-row items-center gap-4">
          <View className="flex-1"><Text className="text-base font-bold text-ink">{formatWhen(start, b.timezone)}</Text><Text className="text-sm text-muted">{service.name}{person ? ` with ${person.displayName}` : ""}</Text></View>
          <Button title="Continue" onPress={() => go("confirm")} />
        </View>
      ),
    );
  }
  if (step === "confirm" && service && start) {
    const pick = (choice: PaymentChoice) => { bookingId.current = ""; setPayment(choice); };
    return page(
      <>
        <View className="gap-1 rounded-3xl bg-shallow p-5">
          <Text className="text-2xl font-bold text-brand">{formatWhen(start, b.timezone)}</Text>
          <View className="flex-row justify-between gap-4"><Text className="flex-1 text-lg text-ink">{service.name}</Text><Text className="text-lg font-bold text-ink">{offer ? formatMoney(price) : range(service.staff.map((p) => p.priceCents))}</Text></View>
          <Muted>{person ? `with ${person.displayName}` : "First available"}, {formatDuration(offer?.durationMins ?? service.durationMins)}</Muted>
        </View>
        <Field label="Your name" value={name} onChangeText={edit(setName)} autoComplete="name" textContentType="name" maxLength={120} />
        {me?.phone && !me.email ? <Muted>Booking with {formatPhone(me.phone)}</Muted> : <Field label="Your phone number" value={phone} onChangeText={edit(setPhone)} autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" />}
        <Field label="Email for a confirmation (optional)" value={email} onChangeText={edit(setEmail)} autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <Field label="Anything they should know? (optional)" value={notes} onChangeText={edit(setNotes)} multiline maxLength={1000} />
        {b.takesPayments && price > 0 && (
          <List>
            {!(b.depositRequired && deposit > 0) && <Choice title="Pay at the appointment" selected={payment === "none"} onPress={() => pick("none")} />}
            {deposit > 0 && deposit < price && <Choice title="Pay a deposit now" right={formatMoney(deposit)} selected={payment === "deposit"} onPress={() => pick("deposit")} />}
            <Choice title="Pay in full now" right={formatMoney(price)} selected={payment === "full"} onPress={() => pick("full")} />
          </List>
        )}
        <Muted>{b.cancellationWindowHours > 0 ? `You can cancel up to ${b.cancellationWindowHours} hours before.` : "You can cancel until it starts."}</Muted>
        {error && <Notice kind="error">{error}</Notice>}
      </>,
      <Button title={payment === "none" ? "Book it" : "Continue to payment"} busy={busy} disabled={!name.trim() || !phone.trim()} onPress={submit} />,
    );
  }
  return page(
    <View className="gap-3">
      {b.services.map((s) => <Card key={s.id} title={s.name} detail={s.description} extra={formatDuration(s.durationMins)} right={range(s.staff.map((p) => p.priceCents))} onPress={() => chooseService(s.id)} />)}
    </View>,
  );
}

function Card({ title, detail, extra, right, icon, onPress }: { title: string; detail?: string | null; extra?: string; right: string; icon?: ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-20 flex-row items-center gap-4 rounded-3xl bg-shallow p-4 active:bg-raised">
      {icon}
      <View className="flex-1"><Text className="text-lg font-bold text-ink">{title}</Text>{detail ? <Muted>{detail}</Muted> : null}{extra && <Text className="mt-1 text-sm font-semibold text-ink">{extra}</Text>}</View>
      <Text className="text-lg font-bold text-ink">{right}</Text>
    </Pressable>
  );
}
