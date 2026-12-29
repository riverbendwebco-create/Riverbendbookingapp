import { SLOT_INTERVAL_MINS } from "@rivbend/shared";
import { Text, View } from "react-native";

export default function Home() {
  return (
    <View className="flex-1 items-center justify-center bg-white px-6">
      <Text className="text-3xl font-semibold text-slate-900">Rivbend</Text>
      <Text className="mt-3 text-center text-slate-600">
        Staging build. Booking in {SLOT_INTERVAL_MINS}-minute slots arrives in Phase 4.
      </Text>
    </View>
  );
}
