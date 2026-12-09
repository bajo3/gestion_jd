import { Image, Text, View } from "react-native";
import { router } from "expo-router";
import { catalogTitle, priceLines } from "@/lib/catalog";
import type { CatalogItem } from "@/lib/types";
import { Card, colors } from "./ui";

export function CatalogCard({ item, note }: { item: CatalogItem; note?: string }) {
  return (
    <Card onPress={() => router.push({ pathname: "/unidad/[id]", params: { id: item.id } })} style={{ padding: 0, overflow: "hidden" }}>
      {item.photo_url ? <Image source={{ uri: item.photo_url }} style={{ width: "100%", height: 180 }} resizeMode="cover" /> : null}
      <View style={{ padding: 14, gap: 4 }}>
        <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>{catalogTitle(item)}</Text>
        <Text style={{ color: colors.muted }}>{[item.year_label, item.km_label, item.version].filter(Boolean).join(" · ")}</Text>
        {priceLines(item).map((line) => (
          <Text key={line} style={{ color: colors.text, fontWeight: "700" }}>{line}</Text>
        ))}
        {note ? <Text style={{ color: colors.ok, fontWeight: "700" }}>{note}</Text> : null}
      </View>
    </Card>
  );
}
