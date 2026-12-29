import Ionicons from "@expo/vector-icons/Ionicons";
import { CATEGORY_LABELS } from "@rivbend/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Tile } from "@/components/tile";
import { Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";
import type { BusinessProfile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

export default function Find() {
  const { me } = useSession();
  const colors = useColors();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, error, reload, refresh, refreshing } = useLoad<{ businesses: BusinessProfile[] }>(`/public/businesses?q=${encodeURIComponent(query)}`);
  // Keep the last list on screen while the next one loads.
  const [shown, setShown] = useState<BusinessProfile[] | null>(null);
  useEffect(() => {
    if (data) setShown(data.businesses);
  }, [data]);
  const first = me?.fullName.trim().split(/\s+/)[0];

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <Title>{first ? `Where to, ${first}?` : "Where do you want to book?"}</Title>
      <TextInput value={text} onChangeText={setText} accessibilityLabel="Search for a business" placeholder="Search by name, city or type" placeholderTextColor={colors.muted} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" className="h-14 rounded-2xl border border-line bg-shallow px-5 text-lg text-ink" />
      {!shown ? <Waiting error={error} retry={reload} /> : (
        <View className="gap-3">
          {error && <Notice kind="error">{error}</Notice>}
          {shown.length === 0 && <Muted>{query ? `Nothing matches "${query}". Try the business's name or its city.` : "No businesses are taking bookings yet."}</Muted>}
          {shown.map((b) => (
            <Pressable key={b.slug} accessibilityRole="button" onPress={() => router.push({ pathname: "/book/[slug]", params: { slug: b.slug } })} className="min-h-24 flex-row items-center gap-4 rounded-3xl bg-shallow p-4 active:bg-raised">
              <Tile name={b.businessName} src={b.logoUrl} color={b.primaryColor} />
              <View className="flex-1"><Text className="text-xl font-bold text-ink">{b.businessName}</Text><Muted>{[CATEGORY_LABELS[b.category], [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" in ")}</Muted></View>
              <Ionicons name="chevron-forward" size={22} color={colors.brand} />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
