import { Image, Text, View } from "react-native";

const initials = (name: string) => name.split(/\s+/).filter((w) => /^[a-z0-9]/i.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
/** A photo or logo, or initials when there isn't one. */
export function Tile({ name, src, round = false, size = 56 }: { name: string; src?: string | null; round?: boolean; size?: number }) {
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 8 };
  if (src) return <Image source={{ uri: src }} accessibilityIgnoresInvertColors style={shape} />;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={shape} className="items-center justify-center border border-line">
      <Text className="text-base font-semibold text-ink">{initials(name)}</Text>
    </View>
  );
}
