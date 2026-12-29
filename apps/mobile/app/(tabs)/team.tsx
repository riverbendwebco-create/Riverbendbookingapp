import { formatWhen } from "@rivbend/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Heading, Link, LinkRow, List, Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";

export default function Team() {
  const { data, error, reload, refresh, refreshing } = useDashboard();
  const [failed, setFailed] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const remove = async (id: string) => {
    setRemoving(id);
    setFailed(null);
    try {
      await api(`/owner/time-off/${id}`, "DELETE");
      await reload();
    } catch (e) {
      setFailed(messageOf(e));
    }
    setRemoving(null);
  };
  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <Title>Team and hours</Title>
      {!data ? <Waiting error={error} retry={reload} /> : (
        <>
          {(failed ?? error) && <Notice kind="error">{failed ?? error}</Notice>}
          <List>
            {data.staff.map((p) => {
              const days = new Set(p.shifts.filter((s) => s.isWorking).map((s) => s.dayOfWeek)).size;
              return <LinkRow key={p.id} title={p.displayName} detail={`${days} ${days === 1 ? "day" : "days"} a week, ${p.offers.length} ${p.offers.length === 1 ? "service" : "services"}${p.isActive ? "" : ". Hidden"}`} onPress={() => router.push({ pathname: "/owner/person", params: { id: p.id } })} />;
            })}
          </List>
          <Button kind="accent" title="Add a person" onPress={() => router.push("/owner/person")} />
          <Heading>Upcoming time off</Heading>
          {data.timeOff.length === 0 ? <Muted>None planned.</Muted> : (
            <List>
              {data.timeOff.map((t) => (
                <View key={t.id} className="flex-row items-center gap-3 border-b border-line py-2">
                  <View className="flex-1"><Text className="text-base font-semibold text-ink">{t.staffId ? data.staff.find((p) => p.id === t.staffId)?.displayName : "Everyone"}</Text><Text className="text-base text-muted">{formatWhen(t.start, data.business.timezone)} to {formatWhen(t.end, data.business.timezone)}{t.reason ? `. ${t.reason}` : ""}</Text></View>
                  {removing === t.id ? <Muted>Removing…</Muted> : <Link title="Remove" onPress={() => void remove(t.id)} />}
                </View>
              ))}
            </List>
          )}
          <Button kind="secondary" title="Add time off" onPress={() => router.push("/owner/time-off")} />
        </>
      )}
    </Screen>
  );
}
