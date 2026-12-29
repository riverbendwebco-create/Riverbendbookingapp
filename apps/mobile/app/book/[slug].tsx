import { formatDuration, formatMoney, formatTime, formatWhen, textOn, utcToLocal, type PaymentChoice } from "@rivbend/shared";
import { randomUUID } from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { WeekPicker } from "@/components/when";
import { Button, Choice, Field, Heading, Link, List, Muted, Notice, Screen, Waiting } from "@/components/ui";
import { api, ApiError, messageOf } from "@/lib/api";
import { registerForPush } from "@/lib/push";
import { useSession } from "@/lib/session";
import type { MyBooking, PublicBusiness, SlotDay } from "@/lib/types";
import { useAction, useLoad } from "@/lib/use-load";

const range = (prices: number[]) => {
  const low = Math.min(...prices);
  return Math.max(...prices) === low ? formatMoney(low) : `from ${formatMoney(low)}`;
};

export default function Book() {
  const slug = String(useLocalSearchParams<{ slug: string }>().slug).toLowerCase();
  const { data, error, reload } = useLoad<PublicBusiness>(`/public/businesses/${encodeURIComponent(slug)}`);
  return (
    <>
      <Stack.Screen options={{ title: data?.businessName ?? "Book" }} />
      {data ? <Flow key={slug} b={data} /> : <Screen><Waiting error={error} retry={reload} /></Screen>}
    </>
  );
}

function Flow({ b }: { b: PublicBusiness }) {
  const { me } = useSession();
  const today = utcToLocal(new Date(), b.timezone).date;
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | "any" | null>(null);
  const [from, setFrom] = useState(today);
  const [days, setDays] = useState<SlotDay[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentChoice>("none");
  const [name, setName] = useState(me?.fullName ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [phone, setPhone] = useState(me?.phone ?? "");
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState<"booked" | "paying" | "unknown" | null>(null);
  const [links, setLinks] = useState<{ manageUrl?: string; payUrl?: string }>({});
  // The same id is sent again on a retry, so a lost reply never books twice.
  const bookingId = useRef("");
  const asked = useRef(0);
  const { busy, error, setError, run } = useAction();

  const service = b.services.find((s) => s.id === serviceId);
  const offer = service?.staff.find((p) => p.id === staffId);
  const price = offer?.priceCents ?? (service ? Math.min(...service.staff.map((p) => p.priceCents)) : 0);
  const deposit = Math.min(service?.depositCents ?? 0, price);

  const load = useCallback(async () => {
    if (!serviceId || !staffId) return;
    const mine = ++asked.current;
    setDays(null);
    setSlotError(null);
    try {
      const who = staffId === "any" ? "" : `&staffId=${staffId}`;
      const result = await api<{ days: SlotDay[] }>(`/public/businesses/${b.slug}/slots?serviceId=${serviceId}&from=${from}&days=7${who}`);
      if (mine !== asked.current) return;
      setDays(result.days);
      setDate(result.days.find((d) => d.slots.length > 0)?.date ?? null);
    } catch (e) {
      if (mine === asked.current) setSlotError(messageOf(e));
    }
  }, [b.slug, serviceId, staffId, from]);
  useEffect(() => void load(), [load]);

  const edit = (set: (v: string) => void) => (v: string) => { bookingId.current = ""; set(v); };
  const chooseService = (id: string) => {
    const next = b.services.find((s) => s.id === id)!;
    setServiceId(id);
    setStart(null);
    setStaffId(next.staff.length === 1 ? next.staff[0]!.id : null);
    setPayment(b.depositRequired && next.depositCents ? "deposit" : "none");
  };

  /** The payment page lives on the web, so ask Rivbend what happened after it closes. */
  const pay = async (payUrl: string) => {
    await WebBrowser.openBrowserAsync(payUrl);
    if (!me) return setDone("unknown");
    const { bookings } = await api<{ bookings: MyBooking[] }>("/users/me/bookings");
    setDone(bookings.some((x) => x.id === bookingId.current && x.status === "confirmed") ? "booked" : "paying");
  };

  const submit = () =>
    run(async () => {
      bookingId.current ||= randomUUID();
      try {
        const result = await api<{ manageUrl?: string; payUrl?: string }>(`/public/businesses/${b.slug}/bookings`, "POST", {
          bookingId: bookingId.current, serviceId, staffId: staffId === "any" ? null : staffId, start,
          customerName: name, customerEmail: email, customerPhone: phone, notes, payment,
        });
        setLinks(result);
        if (result.payUrl) await pay(result.payUrl);
        else setDone("booked");
        if (me) void registerForPush(true);
      } catch (e) {
        if (e instanceof ApiError && e.code === "slot_taken") {
          bookingId.current = "";
          setStart(null);
          void load();
        }
        throw e;
      }
    });

  if (done) {
    return (
      <Screen>
        <Heading>{done === "booked" ? "You're booked" : done === "paying" ? "Your time isn't booked yet" : "Check your email"}</Heading>
        <Text className="text-lg text-ink">{service!.name}, {formatWhen(start!, b.timezone)}</Text>
        {done === "booked" && <Muted>We emailed you the details.</Muted>}
        {done === "paying" && <Muted>We're holding it for a few minutes while you pay.</Muted>}
        {done === "unknown" && <Muted>If your payment went through, your confirmation is on its way. If not, you can still pay now.</Muted>}
        {error && <Notice kind="error">{error}</Notice>}
        {done !== "booked" && <Button title="Go to payment" busy={busy} onPress={() => run(() => pay(links.payUrl!))} />}
        {done === "booked" && me && <Button title="See my bookings" onPress={() => { router.dismissAll(); router.navigate("/bookings"); }} />}
        {done === "booked" && !me && links.manageUrl && <Button kind="secondary" title="View or cancel booking" onPress={() => WebBrowser.openBrowserAsync(links.manageUrl!)} />}
        {!me && <Muted>Sign in before you book next time to keep your bookings here and get reminders on your phone.</Muted>}
      </Screen>
    );
  }

  const shown = days?.find((d) => d.date === date);
  const place = [b.address, [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(", ");
  return (
    <Screen>
      <View style={{ backgroundColor: b.primaryColor }} className="-mx-5 -mt-4 gap-1 px-5 py-6">
        <Text accessibilityRole="header" style={{ color: textOn(b.primaryColor) }} className="text-2xl font-bold">{b.businessName}</Text>
        {place !== "" && <Text style={{ color: textOn(b.primaryColor) }} className="text-base">{place}</Text>}
        {b.phone && <Pressable accessibilityRole="link" accessibilityLabel={`Call ${b.phone}`} hitSlop={10} onPress={() => Linking.openURL(`tel:${b.phone!.replace(/[^\d+]/g, "")}`)}><Text style={{ color: textOn(b.primaryColor) }} className="text-base underline">{b.phone}</Text></Pressable>}
      </View>
      {!b.bookingOpen ? <Notice kind="warn">{b.businessName} isn't taking online bookings right now.</Notice> : b.services.length === 0 ? <Muted>No services to book yet.</Muted> : (
        <>
          <Heading>Choose a service</Heading>
          <List>
            {b.services.map((s) => <Choice key={s.id} title={s.name} right={range(s.staff.map((p) => p.priceCents))} detail={`${formatDuration(s.durationMins)}${s.description ? `. ${s.description}` : ""}`} selected={s.id === serviceId} onPress={() => chooseService(s.id)} />)}
          </List>
          {service && (
            <>
              <Heading>Choose who you'd like</Heading>
              <List>
                {service.staff.length > 1 && <Choice title="First available" detail="Shows every open time" selected={staffId === "any"} onPress={() => { setStaffId("any"); setStart(null); }} />}
                {service.staff.map((o) => {
                  const person = b.staff.find((p) => p.id === o.id)!;
                  return <Choice key={o.id} title={person.displayName} right={formatMoney(o.priceCents)} detail={[person.title, formatDuration(o.durationMins)].filter(Boolean).join(", ")} selected={staffId === o.id} onPress={() => { setStaffId(o.id); setStart(null); }} />;
                })}
              </List>
            </>
          )}
          {service && staffId && (
            <>
              <Heading>Choose a time</Heading>
              <WeekPicker from={from} min={today} value={date} closed={(days ?? []).filter((d) => d.slots.length === 0).map((d) => d.date)} onChange={(d) => { setDate(d); setStart(null); }} onMove={(f) => { setFrom(f); setStart(null); }} />
              {slotError ? <View className="gap-3"><Notice kind="error">{slotError}</Notice><Button kind="secondary" title="Try again" onPress={load} /></View>
                : !days ? <Muted>Finding open times…</Muted>
                : !shown ? <Muted>Nothing is open these 7 days. Try later dates{staffId !== "any" && service.staff.length > 1 ? " or First available" : ""}.</Muted>
                : (
                  <View className="flex-row flex-wrap gap-2">
                    {shown.slots.map((s) => (
                      <Pressable key={s.start} accessibilityRole="button" accessibilityState={{ selected: s.start === start }} onPress={() => { setStart(s.start); bookingId.current = ""; setError(null); }} className={`h-12 w-[31%] items-center justify-center rounded-lg border ${s.start === start ? "border-river bg-river" : "border-field active:bg-shallow"}`}>
                        <Text className={`text-base font-semibold ${s.start === start ? "text-white" : "text-ink"}`}>{formatTime(s.start, b.timezone)}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
            </>
          )}
          {error && !start && <Notice kind="error">{error}</Notice>}
          {service && start && (
            <>
              <Heading>Your details</Heading>
              {!me && <View className="flex-row flex-wrap items-center gap-x-2"><Muted>Have an account?</Muted><Link title="Sign in" onPress={() => router.push("/sign-in")} /></View>}
              <Field label="Name" value={name} onChangeText={edit(setName)} autoComplete="name" textContentType="name" maxLength={120} />
              <Field label="Email" value={email} onChangeText={edit(setEmail)} autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} hint="For your confirmation" />
              <Field label="Phone" value={phone} onChangeText={edit(setPhone)} autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" />
              <Field label="Anything they should know? (optional)" value={notes} onChangeText={edit(setNotes)} multiline maxLength={1000} />
              {b.takesPayments && price > 0 && (
                <List>
                  {!(b.depositRequired && deposit > 0) && <Choice title="Pay at the appointment" selected={payment === "none"} onPress={() => { bookingId.current = ""; setPayment("none"); }} />}
                  {deposit > 0 && deposit < price && <Choice title="Pay a deposit now" right={formatMoney(deposit)} selected={payment === "deposit"} onPress={() => { bookingId.current = ""; setPayment("deposit"); }} />}
                  <Choice title="Pay in full now" right={formatMoney(price)} selected={payment === "full"} onPress={() => { bookingId.current = ""; setPayment("full"); }} />
                </List>
              )}
              <View className="rounded-lg bg-shallow px-4 py-3">
                <Text className="text-base font-semibold text-ink">{service.name}{offer ? ` with ${b.staff.find((p) => p.id === offer.id)!.displayName}` : ""}</Text>
                <Text className="text-base text-ink">{formatWhen(start, b.timezone)}</Text>
                <Text className="text-base text-ink">{offer ? formatMoney(price) : range(service.staff.map((p) => p.priceCents))}</Text>
              </View>
              <Muted>{b.cancellationWindowHours > 0 ? `You can cancel up to ${b.cancellationWindowHours} hours before.` : "You can cancel until it starts."}</Muted>
              {error && <Notice kind="error">{error}</Notice>}
              <Button title={payment === "none" ? "Book it" : "Continue to payment"} busy={busy} disabled={!name.trim() || !email.trim() || !phone.trim()} onPress={submit} />
            </>
          )}
        </>
      )}
    </Screen>
  );
}
