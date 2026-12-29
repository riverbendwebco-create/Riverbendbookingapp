import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { api } from "./api";
import { useSession } from "./session";

const supported = Platform.OS !== "web";
if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** Sends this phone's address to Rivbend. Asks for permission only when `ask` is true. */
export async function registerForPush(ask: boolean): Promise<void> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!supported || !Device.isDevice || !projectId) return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "Bookings", importance: Notifications.AndroidImportance.HIGH });
    }
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && ask && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api("/users/me/push-token", "PUT", { token: data });
  } catch (error) {
    console.warn("Notifications are off:", error);
  }
}

/** Opens the right screen when someone taps a notification. */
export function usePushTaps() {
  const { ready, me, mode } = useSession();
  useEffect(() => {
    if (!ready || !me) return;
    void registerForPush(false);
    if (!supported) return;
    const open = () => router.navigate(mode === "owner" ? "/calendar" : "/bookings");
    if (Notifications.getLastNotificationResponse()) {
      Notifications.clearLastNotificationResponse();
      open();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [ready, me, mode]);
}
