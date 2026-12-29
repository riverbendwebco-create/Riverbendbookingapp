import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { usePushTaps } from "@/lib/push";
import { SessionProvider, useSession } from "@/lib/session";
import { THEMES } from "@/lib/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Screens />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// A booking link opened from outside still gets a Back button to the home tab.
export const unstable_settings = { initialRouteName: "(tabs)" };

function Screens() {
  const { ready, me, mode } = useSession();
  usePushTaps();
  if (!ready) return null;
  const { colors, style } = THEMES[mode];
  return (
    <View style={[{ flex: 1, backgroundColor: colors.page }, style]}>
    <StatusBar style={mode === "owner" ? "dark" : "light"} />
    <Stack screenOptions={{ headerTintColor: colors.brand, headerStyle: { backgroundColor: colors.page }, headerTitleStyle: { color: colors.ink }, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: colors.page } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Home" }} />
      <Stack.Protected guard={!me}>
        <Stack.Screen name="sign-in" options={{ title: "Owner login" }} />
      </Stack.Protected>
      <Stack.Screen name="book/[slug]" options={{ headerShown: false, title: "Book" }} />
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
    </View>
  );
}
