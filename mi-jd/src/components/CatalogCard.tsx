import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space, type } from "@/theme";
import { catalogTitle, isNew, photosOf, priceDrop, prices, specLine } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { money } from "@/lib/format";
import type { CatalogItem } from "@/lib/types";
import { IconButton, T } from "./ui";
import { Photo } from "./Photo";
import { Pop } from "./motion";
import { haptic } from "@/lib/haptics";

/** Etiqueta sobre la foto (alto contraste, se lee sobre cualquier imagen). */
export function PhotoBadge({ label, tone = "light", icon }: { label: string; tone?: "light" | "success"; icon?: "arrow-down" | "sparkles" }) {
  const bg = tone === "success" ? color.success : color.text;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={color.onLight} /> : null}
      <Text style={[type.micro, { color: color.onLight }]}>{label}</Text>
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

/** Tarjeta grande del catalogo: fotos deslizables, favoritos y precio. */
export function CatalogCard({ item }: { item: CatalogItem }) {
  const { isFavorite, favoriteOf, toggle } = useFavorites();
  const photos = photosOf(item);
  const price = prices(item);
  const fav = isFavorite(item.id);
  const drop = priceDrop(item, favoriteOf(item.id));
  const title = catalogTitle(item);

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
          {drop ? <PhotoBadge label={`BAJÓ ${money(drop.diff, item.currency)}`} tone="success" icon="arrow-down" /> : null}
          {isNew(item) ? <PhotoBadge label="NUEVO INGRESO" /> : null}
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
        {item.version ? <T tone="muted" numberOfLines={1}>{item.version}</T> : null}
        {specLine(item) ? <T variant="caption" tone="faint" style={{ marginTop: 2 }}>{specLine(item)}</T> : null}
        <View style={styles.priceRow}>
          <View style={{ flex: 1 }}>
            {price.mainLabel ? <T variant="micro" tone="faint">{price.mainLabel.toUpperCase()}</T> : null}
            <T variant={price.mainLabel ? "price" : "headline"} numberOfLines={1}>{price.main}</T>
          </View>
          {price.secondary ? <T variant="caption" tone="muted" style={{ marginBottom: 4 }}>{price.secondary}</T> : null}
        </View>
        {drop ? <T variant="caption" tone="success">Antes {money(drop.before, item.currency)}</T> : null}
      </View>
    </Pressable>
  );
}

/** Version chica para carruseles (inicio, unidades parecidas). */
export function CatalogMini({ item, width = 232 }: { item: CatalogItem; width?: number }) {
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
        {isNew(item) ? (
          <View style={[styles.badges, { top: space.sm, left: space.sm }]}>
            <PhotoBadge label="NUEVO" />
          </View>
        ) : null}
      </View>
      <View style={{ gap: 1 }}>
        <T variant="bodyStrong" numberOfLines={1}>{title}</T>
        <T variant="caption" tone="faint" numberOfLines={1}>{specLine(item) || item.version || " "}</T>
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
  priceRow: { flexDirection: "row", alignItems: "flex-end", gap: space.md, marginTop: space.md },
});
