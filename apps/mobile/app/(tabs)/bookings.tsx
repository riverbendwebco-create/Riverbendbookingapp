import { formatMoney, formatWhen, type AppointmentStatus } from "@rivbend/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Heading, Link, List, Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { MyBooking } from "@/lib/types";
import { useAction, useLoad } from "@/lib/use-load";

const STATUS: Partial<Record<AppointmentStatus, string>> = { canceled: "Canceled", no_show: "Missed", completed: "Done" };

export default function Bookings() {
  const { me } = useSession();
  const { data, error, reload, refresh, refreshing } = useLoad<{ bookings: MyBooking[] }>(me ? "/users/me/bookings" : null);
  if (!me) {
    return (
      <Screen top>
        <Title>Bookings</Title>
        <Muted>Sign in to see your bookings and get reminders on your phone.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  }
  const now = Date.now();
  const isUpcoming = (b: MyBooking) => b.status === "confirmed" && Date.parse(b.start) > now;
  const upcoming = (data?.bookings ?? []).filter(isUpcoming).reverse();
  const past = (data?.bookings ?? []).filter((b) => !isUpcoming(b));
  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <Title>Bookings</Title>
      {!data ? <Waiting error={error} retry={reload} /> : (
        <>
          {error && <Notice kind="error">{error}</Notice>}
          {upcoming.length === 0 ? <><Muted>You have nothing coming up.</Muted><Button title="Find a business" onPress={() => router.navigate("/")} /></> : <List>{upcoming.map((b) => <Upcoming key={b.id} b={b} reload={reload} />)}</List>}
          {past.length > 0 && (
            <>
              <Heading>Past</Heading>
              <List>
                {past.map((b) => (
                  <View key={b.id} className="border-b border-line py-3">
                    <Text className="text-base font-semibold text-ink">{b.serviceName} at {b.businessName}</Text>
                    <Text className="text-base text-muted">{formatWhen(b.start, b.timezone)}{STATUS[b.status] ? `. ${STATUS[b.status]}` : ""}</Text>
                    <Link title="Book again" onPress={() => router.push({ pathname: "/book/[slug]", params: { slug: b.slug } })} />
                  </View>
                ))}
              </List>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function Upcoming({ b, reload }: { b: MyBooking; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <View className="gap-1 border-b border-line py-4">
      <Text className="text-lg font-bold text-ink">{formatWhen(b.start, b.timezone)}</Text>
      <Text className="text-base text-ink">{b.serviceName} with {b.staffName}</Text>
      <Text className="text-base text-muted">{b.businessName}. {formatMoney(b.priceCents)}{b.paidCents > 0 ? `, ${formatMoney(b.paidCents)} paid` : ""}</Text>
      {error && <Notice kind="error">{error}</Notice>}
      {!asking ? <View className="self-start"><Link title="Cancel booking" onPress={() => setAsking(true)} /></View> : (
        <View className="mt-2 gap-3">
          <Text className="text-base font-semibold text-ink">Cancel this booking?{b.paidCents > 0 ? " Your payment will be refunded." : ""}</Text>
          <View className="flex-row gap-3">
            <Button kind="danger" title="Yes, cancel it" busy={busy} onPress={() => run(async () => { await api(`/booking/${b.manageToken}/cancel`, "POST"); await reload(); })} />
            <Button kind="secondary" title="Keep it" disabled={busy} onPress={() => setAsking(false)} />
          </View>
        </View>
      )}
    </View>
  );
}
