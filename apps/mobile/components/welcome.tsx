import { router } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import { PhoneGate } from "./phone-gate";
import { Screen } from "./ui";

/** The first thing people see: their phone number, with Owner login in the corner. */
export function Welcome() {
  return (
    <Screen top>
      <View className="mb-8 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Image source={require("../assets/logo-mark.png")} accessibilityIgnoresInvertColors style={{ width: 36, height: 36 }} resizeMode="contain" />
          <Text className="text-xl font-bold tracking-tight text-ink">Rivbend</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} className="h-11 justify-center rounded-full border border-line bg-shallow px-4 active:bg-raised"><Text className="text-base font-semibold text-ink">Owner login</Text></Pressable>
      </View>
      <PhoneGate title="Book your next appointment" />
    </Screen>
  );
}
