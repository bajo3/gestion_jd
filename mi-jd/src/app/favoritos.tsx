import { FlatList, RefreshControl, View } from "react-native";
import { router } from "expo-router";
import { useCatalog } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { useCompare } from "@/lib/lists";
import { useSession } from "@/lib/session";
import { CatalogCard } from "@/components/CatalogCard";
import { Button, EmptyState, Notice, Skeleton, T } from "@/components/ui";
import { color, radius, space } from "@/theme";

export default function Favoritos() {
  const { refresh, loading: meLoading, signedIn } = useSession();
  const { favorites } = useFavorites();
  const { items, loading, reload } = useCatalog();
  const list = favorites.map((f) => items.find((i) => i.id === f.price_list_id)).filter((i) => i !== undefined);
  const compare = useCompare();
  const gone = favorites.length - list.length;

  return (
    <FlatList
      style={{ backgroundColor: color.bg }}
      data={list}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => <CatalogCard item={item} />}
      ItemSeparatorComponent={() => <View style={{ height: space.xl }} />}
      contentContainerStyle={{ padding: space.xl, paddingBottom: space.huge }}
      ListHeaderComponent={
        list.length ? (
          <View style={{ gap: space.md, marginBottom: space.xl }}>
            <T tone="muted">{signedIn ? "Si alguna baja de precio te avisamos con una notificación." : "Quedan guardadas en este celular. Si alguna baja de precio, acá te lo marcamos."}</T>
            {list.length > 1 ? (
              <Button
                size="md"
                variant="secondary"
                icon="git-compare-outline"
                title={list.length > compare.max ? `Comparar los últimos ${compare.max}` : "Comparar mis favoritos"}
                onPress={() => {
                  compare.replace(list.slice(0, compare.max).map((i) => i.id));
                  router.push("/comparar");
                }}
              />
            ) : null}
            {!loading && gone > 0 ? <Notice tone="info">{gone === 1 ? "Una unidad que guardaste ya no está publicada." : `${gone} unidades que guardaste ya no están publicadas.`}</Notice> : null}
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        loading ? (
          <Skeleton style={{ aspectRatio: 16 / 10, borderRadius: radius.lg }} />
        ) : (
          <EmptyState
            icon="heart-outline"
            title="Todavía no guardaste unidades"
            text={signedIn ? "Tocá el corazón en las que te gusten. Si bajan de precio, te avisamos." : "Tocá el corazón en las que te gusten y las encontrás acá."}
            action="Ver catálogo"
            onAction={() => router.navigate("/(tabs)/catalogo")}
          />
        )
      }
      refreshControl={<RefreshControl tintColor={color.textMuted} refreshing={meLoading} onRefresh={() => void Promise.all([refresh(), reload()])} />}
    />
  );
}
