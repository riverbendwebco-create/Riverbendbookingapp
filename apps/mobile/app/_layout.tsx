import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { usePushTaps } from "@/lib/push";
import { SessionProvider, useSession } from "@/lib/session";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Screens />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// A booking link opened from outside still gets a Back button to the home tab.
export const unstable_settings = { initialRouteName: "(tabs)" };

function Screens() {
  const { ready, me } = useSession();
  usePushTaps();
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerTintColor: "#12395b", headerTitleStyle: { color: "#13212c" }, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: "#fff" } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Home" }} />
      <Stack.Screen name="book/[slug]" options={{ title: "Book" }} />
      <Stack.Protected guard={!me}>
        <Stack.Screen name="sign-in" options={{ title: "Sign in", presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!!me}>
        <Stack.Screen name="delete-account" options={{ title: "Delete account" }} />
      </Stack.Protected>
      <Stack.Protected guard={!!me?.membership}>
        <Stack.Screen name="owner/add-booking" options={{ title: "Add a booking" }} />
        <Stack.Screen name="owner/service" options={{ title: "Service" }} />
        <Stack.Screen name="owner/person" options={{ title: "Team member" }} />
        <Stack.Screen name="owner/time-off" options={{ title: "Add time off" }} />
      </Stack.Protected>
    </Stack>
  );
}
