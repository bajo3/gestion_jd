import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space, type } from "@/theme";
import { catalogTitle, isNew, photosOf, priceDrop, prices, specLine } from "@/lib/catalog";
import { useCompare } from "@/lib/lists";
import { isArriving, isZeroKm, specParts, versionLabel } from "@/lib/units";
import { useFavorites } from "@/lib/favorites";
import { money } from "@/lib/format";
import type { CatalogItem } from "@/lib/types";
import { toast } from "./Toast";
import { IconButton, T } from "./ui";
import { Photo } from "./Photo";
import { Pop } from "./motion";
import { haptic } from "@/lib/haptics";

/** Etiqueta sobre la foto (alto contraste, se lee sobre cualquier imagen). */
export function PhotoBadge({ label, tone = "light", icon }: { label: string; tone?: "light" | "success" | "brand"; icon?: "arrow-down" | "sparkles" }) {
  const bg = tone === "success" ? color.success : tone === "brand" ? color.brand : color.text;
  const fg = tone === "brand" ? color.onBrand : color.onLight;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[type.micro, { color: fg }]}>{label}</Text>
    </View>
  );
}

function open(item: CatalogItem) {
  router.push({ pathname: "/unidad/[id]", params: { id: item.id } });
}

const MAX_SWIPE = 5;

/** Fotos que se pasan con el dedo dentro de la tarjeta (hasta 5), con puntitos abajo. */
function CardPhotos({ photos }: { photos: string[] }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const list = photos.slice(0, MAX_SWIPE);
  if (list.length <= 1) return <Photo uri={photos[0]} style={StyleSheet.absoluteFill} brand priority="high" />;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / width);
            if (next !== index) {
              setIndex(next);
              haptic.select();
            }
          }}
        >
          {list.map((uri, i) => (
            <Photo key={uri} uri={uri} style={{ width, height: "100%" }} brand priority={i === 0 ? "high" : "low"} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.dots} pointerEvents="none">
        {list.map((uri, i) => (
          <View key={uri} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

/** Etiquetas de la foto, de la más importante a la menos: dos como mucho, una en las chicas. */
function Badges({ item, drop, small = false }: { item: CatalogItem; drop?: number; small?: boolean }) {
  const list = [
    drop ? <PhotoBadge key="drop" label={`BAJÓ ${money(drop, item.currency)}`} tone="success" icon="arrow-down" /> : null,
    isArriving(item) ? <PhotoBadge key="arriving" label="POR LLEGAR" /> : null,
    isZeroKm(item) ? <PhotoBadge key="zero" label="0 KM" tone="brand" /> : null,
    isNew(item) ? <PhotoBadge key="new" label={small ? "NUEVO" : "NUEVO INGRESO"} /> : null,
  ].filter(Boolean);
  return <>{list.slice(0, small ? 1 : 2)}</>;
}

/** Suma o saca la unidad de la comparación. */
export function CompareButton({ item }: { item: CatalogItem }) {
  const { has, toggle, max } = useCompare();
  const on = has(item.id);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        if (!toggle(item.id)) toast(`Podés comparar hasta ${max} unidades. Sacá una para sumar esta.`, "danger");
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? "Sacar de la comparación" : "Comparar"}
      style={({ pressed }) => [styles.compare, on && styles.compareOn, pressed && styles.pressed]}
    >
      <Ionicons name={on ? "checkmark" : "git-compare-outline"} size={16} color={on ? color.text : color.textMuted} />
      <T variant="caption" tone={on ? "default" : "muted"}>{on ? "Elegida" : "Comparar"}</T>
    </Pressable>
  );
}

/** Tarjeta grande del catalogo: fotos deslizables, favoritos y precio. */
export function CatalogCard({ item }: { item: CatalogItem }) {
  const { isFavorite, favoriteOf, toggle } = useFavorites();
  const photos = photosOf(item);
  const price = prices(item);
  const fav = isFavorite(item.id);
  const drop = priceDrop(item, favoriteOf(item.id));
  const title = catalogTitle(item);
  const version = versionLabel(item);

  return (
    <Pressable
      onPress={() => open(item)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${price.main}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.media}>
        <CardPhotos photos={photos} />
        <View style={styles.badges} pointerEvents="none">
          <Badges item={item} drop={drop?.diff} />
        </View>
        <View style={styles.heart}>
          <Pop trigger={fav}>
            <IconButton
              icon={fav ? "heart" : "heart-outline"}
              tone={fav ? "accent" : "default"}
              variant="glass"
              size={40}
              label={fav ? "Quitar de favoritos" : "Guardar en favoritos"}
              onPress={() => void toggle(item)}
            />
          </Pop>
        </View>
        {photos.length > 1 ? (
          <View style={styles.count} pointerEvents="none">
            <Ionicons name="images-outline" size={13} color={color.text} />
            <Text style={[type.micro, { color: color.text }]}>{photos.length}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <T variant="headline" numberOfLines={1}>{title}</T>
        {version ? <T tone="muted" numberOfLines={1}>{version}</T> : null}
        <View style={styles.specs}>
          {specParts(item).filter((v) => v !== "0 km").map((v) => (
            <View key={v} style={styles.spec}>
              <T variant="caption">{v}</T>
            </View>
          ))}
        </View>
        <View style={styles.priceRow}>
          <View style={{ flex: 1 }}>
            {price.mainLabel ? <T variant="caption" tone="faint">{price.secondary ? `${price.mainLabel} · ${price.secondary}` : price.mainLabel}</T> : null}
            <T variant={price.mainLabel ? "price" : "headline"} numberOfLines={1}>{price.main}</T>
          </View>
          <CompareButton item={item} />
        </View>
        {drop ? <T variant="caption" tone="success">Antes {money(drop.before, item.currency)}</T> : null}
      </View>
    </Pressable>
  );
}

/** Version chica para carruseles (inicio, unidades parecidas) y para la grilla del catálogo. */
export function CatalogMini({ item, width = 232, heart = false }: { item: CatalogItem; width?: number; heart?: boolean }) {
  const { isFavorite, toggle } = useFavorites();
  const fav = isFavorite(item.id);
  const photos = photosOf(item);
  const price = prices(item);
  const title = catalogTitle(item);
  return (
    <Pressable
      onPress={() => open(item)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${price.main}`}
      style={({ pressed }) => [{ width, gap: space.sm }, pressed && styles.pressed]}
    >
      <View style={{ width, height: Math.round(width * 0.68), borderRadius: radius.md, overflow: "hidden" }}>
        <Photo uri={photos[0]} style={StyleSheet.absoluteFill} brand />
        <View style={[styles.badges, { top: space.sm, left: space.sm }]} pointerEvents="none">
          <Badges item={item} small />
        </View>
        {heart ? (
          <View style={{ position: "absolute", top: 4, right: 4 }}>
            <Pop trigger={fav}>
              <IconButton icon={fav ? "heart" : "heart-outline"} tone={fav ? "accent" : "default"} variant="glass" size={34} label={fav ? "Quitar de favoritos" : "Guardar en favoritos"} onPress={() => void toggle(item)} />
            </Pop>
          </View>
        ) : null}
      </View>
      <View style={{ gap: 1 }}>
        <T variant="bodyStrong" numberOfLines={1}>{title}</T>
        <T variant="caption" tone="faint" numberOfLines={1}>{specLine(item) || versionLabel(item) || " "}</T>
        <T variant="headline" style={{ marginTop: 2 }} numberOfLines={1}>{price.main}</T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, overflow: "hidden" },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  media: { aspectRatio: 16 / 10, backgroundColor: color.elevated },
  badges: { position: "absolute", top: space.md, left: space.md, gap: 6, alignItems: "flex-start" },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.sm },
  heart: { position: "absolute", top: space.sm, right: space.sm },
  count: {
    position: "absolute",
    right: space.md,
    bottom: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: color.scrim,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  body: { padding: space.lg, paddingTop: space.md, gap: 0 },
  dots: { position: "absolute", bottom: space.md, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(243,242,239,0.45)" },
  dotActive: { width: 16, backgroundColor: color.text },
  specs: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
  spec: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: color.elevated },
  priceRow: { flexDirection: "row", alignItems: "flex-end", gap: space.md, marginTop: space.md },
  compare: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line },
  compareOn: { backgroundColor: color.brandSoft, borderColor: color.brand },
});
