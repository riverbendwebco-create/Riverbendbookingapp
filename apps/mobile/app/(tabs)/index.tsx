import { CATEGORY_LABELS } from "@rivbend/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { LinkRow, List, Muted, Notice, Screen, Title, Waiting } from "@/components/ui";
import type { BusinessProfile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

export default function Find() {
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

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <Title>Book an appointment</Title>
      <TextInput value={text} onChangeText={setText} accessibilityLabel="Search for a business" placeholder="Business, city or type" placeholderTextColor="#536471" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" className="h-12 rounded-lg border border-field bg-white px-4 text-base text-ink" />
      {!shown ? <Waiting error={error} retry={reload} /> : (
        <View className="gap-3">
          {error && <Notice kind="error">{error}</Notice>}
          {shown.length === 0 ? <Muted>{query ? `Nothing matches "${query}". Try the business's name or its city.` : "No businesses are taking bookings yet."}</Muted> : (
            <List>
              {shown.map((b) => (
                <LinkRow key={b.slug} title={b.businessName} detail={[CATEGORY_LABELS[b.category], [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" in ")} onPress={() => router.push({ pathname: "/book/[slug]", params: { slug: b.slug } })} />
              ))}
            </List>
          )}
        </View>
      )}
    </Screen>
  );
}
