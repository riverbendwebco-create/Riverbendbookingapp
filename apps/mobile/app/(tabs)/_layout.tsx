import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { useSession } from "@/lib/session";

const icon = (name: ComponentProps<typeof Ionicons>["name"]) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

export default function TabLayout() {
  const { me, mode } = useSession();
  const owner = mode === "owner";
  const manages = owner && me?.membership?.role === "owner";
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: "#12395b", tabBarInactiveTintColor: "#536471", tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: "600" }, sceneStyle: { backgroundColor: "#fff" } }}>
      <Tabs.Protected guard={!owner}>
        <Tabs.Screen name="index" options={{ title: "Find", tabBarIcon: icon("search") }} />
        <Tabs.Screen name="bookings" options={{ title: "Bookings", tabBarIcon: icon("calendar-outline") }} />
      </Tabs.Protected>
      <Tabs.Protected guard={owner}>
        <Tabs.Screen name="calendar" options={{ title: "Calendar", tabBarIcon: icon("calendar") }} />
      </Tabs.Protected>
      <Tabs.Protected guard={manages}>
        <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: icon("pricetag-outline") }} />
        <Tabs.Screen name="team" options={{ title: "Team", tabBarIcon: icon("people-outline") }} />
      </Tabs.Protected>
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-circle-outline") }} />
    </Tabs>
  );
}
