import { formatDuration, formatMoney } from "@rivbend/shared";
import { router } from "expo-router";
import { Button, LinkRow, List, Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import { useDashboard } from "@/lib/dashboard";

export default function Services() {
  const { data, error, reload, refresh, refreshing } = useDashboard();
  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <Title>Services</Title>
      {!data ? <Waiting error={error} retry={reload} /> : (
        <>
          {error && <Notice kind="error">{error}</Notice>}
          <Button kind="accent" title="Add a service" onPress={() => router.push("/owner/service")} />
          {data.services.length === 0 ? <Muted>No services yet.</Muted> : (
            <List>{data.services.map((s) => <LinkRow key={s.id} title={s.name} detail={`${formatDuration(s.durationMins)}${s.isActive ? "" : ". Hidden"}`} right={formatMoney(s.priceCents)} onPress={() => router.push({ pathname: "/owner/service", params: { id: s.id } })} />)}</List>
          )}
        </>
      )}
    </Screen>
  );
}
