import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { Button, LinkRow, List, Muted, Screen, Title } from "@/components/ui";
import { API_URL } from "@/lib/api";
import { useSession } from "@/lib/session";

export default function Account() {
  const { me, mode, setMode, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <Screen top>
      <Title>Account</Title>
      {me ? (
        <View><Text className="text-lg font-semibold text-ink">{me.fullName}</Text><Text className="text-base text-muted">{me.email}</Text></View>
      ) : (
        <><Muted>Sign in to keep your bookings here and get reminders.</Muted><Button title="Sign in" onPress={() => router.push("/sign-in")} /></>
      )}
      {me?.membership && <Button kind="accent" title={mode === "owner" ? "Book an appointment for myself" : "Go to my business"} onPress={() => { setMode(mode === "owner" ? "book" : "owner"); router.navigate(mode === "owner" ? "/" : "/calendar"); }} />}
      <List>
        <LinkRow title="Notifications" detail="Choose alerts in your phone's settings" onPress={() => Linking.openSettings()} />
        <LinkRow title="Privacy" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/privacy`)} />
        <LinkRow title="Contact us" onPress={() => Linking.openURL("mailto:riverbendwebco@gmail.com")} />
        {me && <LinkRow title="Delete account" onPress={() => router.push("/delete-account")} />}
      </List>
      {me && <Button kind="secondary" title="Sign out" busy={busy} onPress={async () => { setBusy(true); await signOut(); setBusy(false); }} />}
    </Screen>
  );
}
