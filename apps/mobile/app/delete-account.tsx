import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text } from "react-native";
import { Button, Field, Muted, Notice, Screen } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useAction } from "@/lib/use-load";

export default function DeleteAccount() {
  const { me, forget } = useSession();
  const [confirm, setConfirm] = useState("");
  const { busy, error, run } = useAction();
  const owner = me?.membership?.role === "owner";
  const remove = () =>
    run(async () => {
      let appleAuthorizationCode: string | null = null;
      if (me?.usesApple && Platform.OS === "ios") {
        // Apple needs a fresh sign-in to end the link between the two accounts.
        try {
          appleAuthorizationCode = (await AppleAuthentication.signInAsync()).authorizationCode;
        } catch (e) {
          if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
        }
      }
      await api("/users/me", "DELETE", { confirm: "DELETE", appleAuthorizationCode });
      router.dismissAll();
      await forget();
    });
  return (
    <Screen>
      <Text className="text-base text-ink">
        {owner
          ? "This deletes your business, booking page, team and booking history. Upcoming bookings are canceled, and anything customers paid online for them is refunded."
          : "This deletes your account and cancels your upcoming bookings."}
      </Text>
      <Muted>It can't be undone.</Muted>
      <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
      {error && <Notice kind="error">{error}</Notice>}
      <Button kind="danger" title="Delete forever" busy={busy} disabled={confirm.trim().toUpperCase() !== "DELETE"} onPress={remove} />
      <Button kind="secondary" title="Keep my account" disabled={busy} onPress={() => router.back()} />
    </Screen>
  );
}
