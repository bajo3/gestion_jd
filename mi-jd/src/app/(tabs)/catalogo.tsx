import { useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { brandLabel, SORT_LABELS, sortCatalog, useCatalog, type SortKey } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { CatalogCard } from "@/components/CatalogCard";
import { Chip, ChipRow, EmptyState, IconButton, Notice, Row, SearchField, Sheet, SheetOption, Skeleton, T } from "@/components/ui";
import { BrandMark, FadeIn } from "@/components/motion";
import { color, radius, space } from "@/theme";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function CardSkeleton() {
  return (
    <View style={{ gap: space.md }}>
      <Skeleton style={{ aspectRatio: 16 / 10, borderRadius: radius.lg }} />
      <Skeleton style={{ height: 22, width: "60%" }} />
      <Skeleton style={{ height: 16, width: "40%" }} />
    </View>
  );
}

export default function Catalogo() {
  const { items, loading, error, reload } = useCatalog();
  const { favorites } = useFavorites();
  const [brand, setBrand] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("recomendados");
  const [sorting, setSorting] = useState(false);

  const brands = useMemo(() => [...new Set(items.map((i) => i.brand).filter(Boolean))].sort(), [items]);
  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const filtered = items.filter((i) => {
      if (brand && i.brand !== brand) return false;
      const haystack = normalize(`${i.brand} ${i.unit} ${i.version ?? ""} ${i.year_label ?? ""} ${i.color ?? ""} ${i.gearbox ?? ""} ${i.fuel ?? ""}`);
      return words.every((w) => haystack.includes(w));
    });
    return sortCatalog(filtered, sort);
  }, [items, brand, query, sort]);
  const filtering = Boolean(brand || query);

  const header = (
    <View style={{ gap: space.lg, paddingTop: space.sm, paddingBottom: space.sm }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <T variant="title">Catálogo</T>
          <BrandMark style={{ marginTop: 4, marginBottom: 6 }} />
          <T tone="muted">{items.length ? `${items.length} unidades disponibles` : "Unidades disponibles en la agencia"}</T>
        </View>
        <View>
          <IconButton icon="heart-outline" label="Mis favoritos" onPress={() => router.push("/favoritos")} />
          {favorites.length ? (
            <View
              style={{
                position: "absolute",
                top: -2,
                right: -2,
                minWidth: 18,
                height: 18,
                borderRadius: 9,
                paddingHorizontal: 4,
                backgroundColor: color.brand,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T variant="micro">{favorites.length}</T>
            </View>
          ) : null}
        </View>
      </Row>
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscá modelo, versión o año" />
      {brands.length > 1 ? (
        <View style={{ marginRight: -space.xl }}>
          <ChipRow>
            <Chip label="Todas" active={!brand} onPress={() => setBrand("")} />
            {brands.map((b) => <Chip key={b} label={brandLabel(b)} active={brand === b} onPress={() => setBrand(brand === b ? "" : b)} />)}
          </ChipRow>
        </View>
      ) : null}
      <Row style={{ justifyContent: "space-between" }}>
        <T variant="label" tone="muted">
          {loading && !items.length ? "Cargando…" : `${visible.length} ${visible.length === 1 ? "resultado" : "resultados"}`}
        </T>
        <Chip icon="swap-vertical" label={SORT_LABELS[sort]} onPress={() => setSorting(true)} />
      </Row>
      <Notice>{error}</Notice>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={["top"]}>
      <FlatList
        data={loading && !items.length ? [] : visible}
        keyExtractor={(i) => i.id}
        renderItem={({ item, index }) => (
          <FadeIn delay={index < 4 ? index * 70 : 0}>
            <CatalogCard item={item} />
          </FadeIn>
        )}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: space.xl }} />}
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: space.xxl }}>
              <CardSkeleton />
              <CardSkeleton />
            </View>
          ) : error ? (
            <EmptyState icon="cloud-offline-outline" title="No pudimos cargar el catálogo" text="Revisá la conexión y probá de nuevo." action="Reintentar" onAction={() => void reload()} />
          ) : filtering ? (
            <EmptyState
              icon="search-outline"
              title="No hay unidades con esa búsqueda"
              text="Probá con otra marca o menos palabras."
              action="Limpiar filtros"
              onAction={() => {
                setBrand("");
                setQuery("");
              }}
            />
          ) : (
            <EmptyState icon="car-sport-outline" title="No hay unidades publicadas" text="Volvé en unos días: entran unidades todas las semanas." />
          )
        }
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.huge, gap: 0 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl tintColor={color.textMuted} refreshing={loading && items.length > 0} onRefresh={() => void reload()} />}
      />
      <Sheet visible={sorting} onClose={() => setSorting(false)} title="Ordenar por">
        {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
          <SheetOption
            key={key}
            label={SORT_LABELS[key]}
            selected={sort === key}
            onPress={() => {
              setSort(key);
              setSorting(false);
            }}
          />
        ))}
        <View style={{ height: space.sm }} />
      </Sheet>
    </SafeAreaView>
  );
}
