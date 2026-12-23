import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brandLabel, SORT_LABELS, sortCatalog, useCatalog, type SortKey } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { searchLabel, useSavedSearches } from "@/lib/searches";
import { useSession } from "@/lib/session";
import { track } from "@/lib/track";
import { countFilters, matches, mixedCurrencies, NO_FILTERS, type Filters } from "@/lib/filters";
import { storage } from "@/lib/storage";
import { colorText, fuelText, gearboxText, unitTitle, versionLabel } from "@/lib/units";
import { CatalogCard, CatalogMini } from "@/components/CatalogCard";
import { CompareBar } from "@/components/CompareBar";
import { FilterSheet } from "@/components/FilterSheet";
import { OfflineNotice } from "@/components/OfflineNotice";
import { Button, Chip, ChipRow, EmptyState, IconButton, Notice, Row, SearchField, Sheet, SheetOption, Skeleton, T } from "@/components/ui";
import { BrandMark, FadeIn } from "@/components/motion";
import { color, radius, space } from "@/theme";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "Avisame cuando entre": aparece al buscar, así el cliente no tiene que volver a mirar. */
function SaveSearch({ texto, marca }: { texto: string; marca: string }) {
  const { signedIn } = useSession();
  const { isSaved, save } = useSavedSearches();
  const saved = isSaved(texto, marca);
  const label = searchLabel({ texto, marca });
  // Sin cuenta no hay a quién mandarle el aviso: deja el teléfono y lo llaman.
  const ask = () => (signedIn ? void save(texto, marca) : router.push({ pathname: "/contacto", params: { mensaje: `Busco: ${label}. Avísenme cuando entre uno.` } }));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingLeft: space.lg, borderRadius: radius.lg, backgroundColor: color.surface }}>
      <Ionicons name={saved ? "notifications" : "notifications-outline"} size={20} color={saved ? color.success : color.accent} />
      <View style={{ flex: 1 }}>
        <T variant="label">{saved ? "Te avisamos cuando entre" : "¿Querés que te avisemos?"}</T>
        <T variant="caption" tone="muted" numberOfLines={1}>{saved ? `Búsqueda guardada: ${label}` : `Cuando entre "${label}"`}</T>
      </View>
      {saved ? null : <Button size="md" variant="secondary" title="Avisame" onPress={ask} />}
    </View>
  );
}

const VIEW_KEY = "mi-jd-catalogo-vista";

/** Tarjetas grandes o grilla de a dos; queda como la dejó el cliente. */
function useGrid() {
  const [grid, setGrid] = useState(false);
  useEffect(() => {
    void storage.get(VIEW_KEY).then((v) => setGrid(v === "grilla"));
  }, []);
  const toggle = () => {
    setGrid(!grid);
    void storage.set(VIEW_KEY, grid ? "lista" : "grilla").catch(() => undefined);
  };
  return { grid, toggle };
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
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { grid, toggle: toggleGrid } = useGrid();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - space.xl * 2 - space.lg) / 2);
  const params = useLocalSearchParams<{ q?: string; marca?: string }>();

  // Desde un aviso de búsqueda guardada: abre el catálogo con esa búsqueda.
  useEffect(() => {
    if (params.q === undefined && params.marca === undefined) return;
    setFilters(NO_FILTERS);
    if (params.q !== undefined) setQuery(String(params.q));
    if (params.marca !== undefined) setBrand(String(params.marca));
  }, [params.q, params.marca]);

  // Qué buscan los clientes (CRM > MI-JD > Uso): solo búsquedas que se quedaron un rato.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    const id = setTimeout(() => track("busqueda", [brand, q].filter(Boolean).join(" ").toLowerCase()), 1500);
    return () => clearTimeout(id);
  }, [query, brand]);

  const brands = useMemo(() => [...new Set(items.map((i) => i.brand).filter(Boolean))].sort(), [items]);
  const found = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (brand && i.brand !== brand) return false;
      const haystack = normalize(`${i.brand} ${i.unit} ${i.version ?? ""} ${i.year_label ?? ""} ${colorText(i.color)} ${unitTitle(i)} ${versionLabel(i)} ${gearboxText(i.gearbox)} ${fuelText(i.fuel)}`);
      return words.every((w) => haystack.includes(w));
    });
  }, [items, brand, query]);
  const visible = useMemo(() => sortCatalog(found.filter((i) => matches(i, filters)), sort), [found, filters, sort]);
  const active = countFilters(filters);
  const filtering = Boolean(brand || query || active);
  const byPrice = sort === "precio_asc" || sort === "precio_desc";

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
      <OfflineNotice />
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscá modelo, versión o año" />
      {brands.length > 1 ? (
        <View style={{ marginRight: -space.xl }}>
          <ChipRow>
            <Chip label="Todas" active={!brand} onPress={() => setBrand("")} />
            {brands.map((b) => <Chip key={b} label={brandLabel(b)} active={brand === b} onPress={() => setBrand(brand === b ? "" : b)} />)}
          </ChipRow>
        </View>
      ) : null}
      <Row>
        <Chip icon="options-outline" label={active ? `Filtros · ${active}` : "Filtros"} active={active > 0} onPress={() => setFilterOpen(true)} />
        <Chip icon="swap-vertical" label={SORT_LABELS[sort]} onPress={() => setSorting(true)} />
        <View style={{ flex: 1 }} />
        <IconButton icon={grid ? "square-outline" : "grid-outline"} label={grid ? "Ver tarjetas grandes" : "Ver en grilla"} variant="plain" size={38} onPress={toggleGrid} />
      </Row>
      {filtering && !loading ? (
        <T variant="label" tone="muted">{`${visible.length} ${visible.length === 1 ? "resultado" : "resultados"}`}</T>
      ) : null}
      {byPrice && mixedCurrencies(visible) ? <T variant="caption" tone="faint">Primero las que están en pesos, después las que están en dólares.</T> : null}
      {filtering && !loading && (query.trim().length >= 2 || brand) && !active ? <SaveSearch texto={query.trim()} marca={brand} /> : null}
      <Notice>{error}</Notice>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={["top"]}>
      <FlatList
        data={loading && !items.length ? [] : visible}
        keyExtractor={(i) => i.id}
        key={grid ? "grilla" : "lista"}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? { gap: space.lg } : undefined}
        renderItem={({ item, index }) => (
          <FadeIn delay={index < 4 ? index * 70 : 0}>
            {grid ? <CatalogMini item={item} width={tile} heart /> : <CatalogCard item={item} />}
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
              text="Probá con otra marca o menos palabras. O tocá Avisame y te avisamos apenas entre."
              action="Limpiar filtros"
              onAction={() => {
                setFilters(NO_FILTERS);
                setBrand("");
                setQuery("");
              }}
            />
          ) : (
            <EmptyState icon="car-sport-outline" title="No hay unidades publicadas" text="Volvé en unos días: entran unidades todas las semanas." />
          )
        }
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.huge * 2, gap: 0 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl tintColor={color.textMuted} refreshing={loading && items.length > 0} onRefresh={() => void reload()} />}
      />
      <CompareBar />
      <FilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)} value={filters} onChange={setFilters} items={found} />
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
