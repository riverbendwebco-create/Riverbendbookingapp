import { parseMoney } from "@rivbend/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Field, Muted, Notice, Screen, Toggle, Waiting } from "@/components/ui";
import { api } from "@/lib/api";
import { useDashboard } from "@/lib/dashboard";
import { dollars, wholeNumber } from "@/lib/numbers";
import type { OwnerService } from "@/lib/types";
import { useAction } from "@/lib/use-load";

export default function ServiceScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, reload } = useDashboard();
  const service = data?.services.find((s) => s.id === id);
  return (
    <>
      <Stack.Screen options={{ title: id ? "Edit service" : "Add a service" }} />
      {!data ? <Screen><Waiting error={error} retry={reload} /></Screen> : id && !service ? <Screen><Muted>That service isn't here anymore.</Muted></Screen> : <Form service={service} next={data.services.length} />}
    </>
  );
}

function Form({ service: s, next }: { service?: OwnerService; next: number }) {
  const [name, setName] = useState(s?.name ?? "");
  const [description, setDescription] = useState(s?.description ?? "");
  const [price, setPrice] = useState(dollars(s?.priceCents));
  const [deposit, setDeposit] = useState(dollars(s?.depositCents));
  const [mins, setMins] = useState(String(s?.durationMins ?? 30));
  const [buffer, setBuffer] = useState(String(s?.bufferAfterMins ?? 0));
  const [isActive, setActive] = useState(s?.isActive ?? true);
  const { busy, error, setError, run } = useAction();
  const save = () => {
    const priceCents = parseMoney(price);
    const depositCents = deposit.trim() ? parseMoney(deposit) : null;
    const durationMins = wholeNumber(mins);
    const bufferAfterMins = wholeNumber(buffer || "0");
    if (priceCents === null) return setError("Enter a price, such as 45 or 45.50.");
    if (deposit.trim() && depositCents === null) return setError("Enter a deposit, such as 10, or leave it empty.");
    if (durationMins === null || durationMins < 5) return setError("Enter at least 5 minutes.");
    if (bufferAfterMins === null) return setError("Enter cleanup time in minutes, or 0.");
    void run(async () => {
      const body = { name, description, priceCents, depositCents, durationMins, bufferAfterMins, isActive, sortOrder: s?.sortOrder ?? next };
      await api(s ? `/owner/services/${s.id}` : "/owner/services", s ? "PUT" : "POST", body);
      router.back();
    });
  };
  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} maxLength={120} />
      <Field label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={2000} />
      <View className="flex-row gap-4">
        <View className="flex-1"><Field label="Price ($)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" /></View>
        <View className="flex-1"><Field label="Deposit ($)" value={deposit} onChangeText={setDeposit} keyboardType="decimal-pad" hint="Optional" /></View>
      </View>
      <View className="flex-row gap-4">
        <View className="flex-1"><Field label="Minutes" value={mins} onChangeText={setMins} keyboardType="number-pad" /></View>
        <View className="flex-1"><Field label="Cleanup after" value={buffer} onChangeText={setBuffer} keyboardType="number-pad" hint="Minutes" /></View>
      </View>
      <Toggle label="Customers can book this" value={isActive} onChange={setActive} />
      {!s && <Muted>Then choose who does it under Team.</Muted>}
      {error && <Notice kind="error">{error}</Notice>}
      <Button title="Save service" busy={busy} disabled={!name.trim()} onPress={save} />
    </Screen>
  );
}
