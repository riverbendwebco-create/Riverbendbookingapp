import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Welcome } from "@/components/welcome";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

const icon = (name: ComponentProps<typeof Ionicons>["name"]) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

export default function TabLayout() {
  const { me, mode } = useSession();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const owner = mode === "owner";
  // Hooks are above this line. Signed-out people see the phone number screen instead of the tabs.
  if (!me) return <Welcome />;
  const manages = owner && me?.membership?.role === "owner";
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.brand, tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 60 + bottom, backgroundColor: colors.page, borderTopColor: colors.line }, tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: "600" }, sceneStyle: { backgroundColor: colors.page } }}>
      <Tabs.Protected guard={!owner}>
        <Tabs.Screen name="index" options={{ title: "Book", tabBarIcon: icon("add") }} />
        <Tabs.Screen name="bookings" options={{ title: "Bookings", tabBarIcon: icon("calendar-outline") }} />
      </Tabs.Protected>
      <Tabs.Protected guard={owner}>
        <Tabs.Screen name="calendar" options={{ title: "Calendar", tabBarIcon: icon("calendar-outline") }} />
      </Tabs.Protected>
      <Tabs.Protected guard={manages}>
        <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: icon("pricetag-outline") }} />
        <Tabs.Screen name="team" options={{ title: "Team", tabBarIcon: icon("people-outline") }} />
      </Tabs.Protected>
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
