import { FlatList, View } from "react-native";
import type { CatalogItem } from "@/lib/types";
import { space } from "@/theme";
import { CatalogMini } from "./CatalogCard";
import { Row, Skeleton } from "./ui";

/** Fila de unidades que se desliza de borde a borde. */
export function CatalogCarousel({ items, loading, width = 264, heart }: { items: CatalogItem[]; loading?: boolean; width?: number; heart?: boolean }) {
  if (loading && !items.length) {
    return (
      <Row gap={space.lg}>
        <Skeleton style={{ width, height: 180 }} />
        <Skeleton style={{ width, height: 180 }} />
      </Row>
    );
  }
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => <CatalogMini item={item} width={width} heart={heart} />}
      ItemSeparatorComponent={() => <View style={{ width: space.lg }} />}
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -space.xl }}
      contentContainerStyle={{ paddingHorizontal: space.xl }}
    />
  );
}
