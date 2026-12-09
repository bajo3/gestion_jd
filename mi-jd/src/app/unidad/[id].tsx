import { useMemo, useState } from "react";
import { FlatList, ScrollView, Share, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { catalogTitle, isNew, photosOf, priceDrop, prices, referencePrice, useCatalog } from "@/lib/catalog";
import { useFavorites } from "@/lib/favorites";
import { useSession } from "@/lib/session";
import { money } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { AGENCIA, SUCURSALES } from "@/lib/config";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import type { CatalogItem } from "@/lib/types";
import { Gallery } from "@/components/Gallery";
import { CatalogMini, PhotoBadge } from "@/components/CatalogCard";
import { toast } from "@/components/Toast";
import { Button, EmptyState, IconButton, ListGroup, ListRow, Notice, Row, Section, Skeleton, StickyBar, Surface, T, type IconName } from "@/components/ui";
import { color, space } from "@/theme";

type Spec = { icon: IconName; label: string; value: string | null | undefined };

function SpecGrid({ specs }: { specs: Spec[] }) {
  const list = specs.filter((s) => s.value);
  if (!list.length) return null;
  return (
    <Surface style={styles.grid}>
      {list.map((s) => (
        <View key={s.label} style={styles.spec}>
          <Ionicons name={s.icon} size={20} color={color.textMuted} />
          <View style={{ flex: 1 }}>
            <T variant="caption" tone="faint">{s.label}</T>
            <T variant="bodyStrong" numberOfLines={2}>{s.value}</T>
          </View>
        </View>
      ))}
    </Surface>
  );
}

/** Unidades parecidas: misma marca o precio cercano (+-25%). */
function similarTo(item: CatalogItem, items: CatalogItem[]) {
  const price = referencePrice(item);
  return items
    .filter((i) => i.id !== item.id && i.currency === item.currency)
    .map((i) => {
      const p = referencePrice(i);
      const near = price && p ? Math.abs(p - price) / price : 1;
      return { i, score: (i.brand === item.brand ? 0 : 1) + Math.min(near, 1) };
    })
    .filter((x) => x.score < 1.25)
    .sort((a, b) => a.score - b.score)
    .slice(0, 8)
    .map((x) => x.i);
}

export default function Unidad() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { items, loading } = useCatalog();
  const { me, refresh } = useSession();
  const { isFavorite, favoriteOf, toggle } = useFavorites();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const item = items.find((i) => i.id === id);
  const similar = useMemo(() => (item ? similarTo(item, items) : []), [item, items]);

  const top = (
    <View style={[styles.topBar, { top: insets.top + space.sm }]} pointerEvents="box-none">
      <IconButton icon="chevron-back" label="Volver" variant="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/catalogo"))} />
      {item ? (
        <Row>
          <IconButton icon="share-outline" label="Compartir" variant="glass" onPress={() => void share(item)} />
          <IconButton
            icon={isFavorite(item.id) ? "heart" : "heart-outline"}
            tone={isFavorite(item.id) ? "accent" : "default"}
            label={isFavorite(item.id) ? "Quitar de favoritos" : "Guardar en favoritos"}
            variant="glass"
            onPress={() => void toggle(item)}
          />
        </Row>
      ) : null}
    </View>
  );

  if (!item) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        {loading ? (
          <View style={{ gap: space.lg }}>
            <Skeleton style={{ aspectRatio: 4 / 3, borderRadius: 0 }} />
            <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
              <Skeleton style={{ height: 30, width: "70%" }} />
              <Skeleton style={{ height: 36, width: "45%" }} />
            </View>
          </View>
        ) : (
          <View style={{ padding: space.xl, paddingTop: insets.top + 80 }}>
            <EmptyState icon="car-sport-outline" title="Esta unidad ya no está publicada" text="Puede que se haya vendido. Mirá las otras unidades del catálogo." action="Ver catálogo" onAction={() => router.replace("/(tabs)/catalogo")} />
          </View>
        )}
        {top}
      </View>
    );
  }

  const unit = item;
  const title = catalogTitle(unit);
  const price = prices(unit);
  const photos = photosOf(unit);
  const drop = priceDrop(unit, favoriteOf(unit.id));
  const asked = me?.requests.some((r) => r.price_list_id === unit.id && (r.estado === "nueva" || r.estado === "en_curso"));

  async function share(target: CatalogItem) {
    const p = prices(target);
    const lines = [`${catalogTitle(target)}${target.year_label ? ` ${target.year_label}` : ""}`, target.version, p.main, `${AGENCIA.nombre}`, photosOf(target)[0]];
    await Share.share({ message: lines.filter(Boolean).join("\n") }).catch(() => undefined);
  }

  async function interested() {
    setSending(true);
    setError("");
    try {
      await api.addRequest({ tipo: "consulta_unidad", price_list_id: unit.id });
      haptic.success();
      toast("Listo. Un vendedor te va a contactar.");
      await refresh();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setSending(false);
    }
  }

  const specs: Spec[] = [
    { icon: "calendar-outline", label: "Año", value: unit.year_label },
    { icon: "speedometer-outline", label: "Kilómetros", value: unit.km_label },
    { icon: "cog-outline", label: "Caja", value: unit.gearbox },
    { icon: "flame-outline", label: "Combustible", value: unit.fuel },
    { icon: "hardware-chip-outline", label: "Motor", value: unit.displacement },
    { icon: "git-merge-outline", label: "Tracción", value: unit.traction },
    { icon: "color-palette-outline", label: "Color", value: unit.color },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
        <Gallery photos={photos} />
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.xl, gap: space.xxl }}>
          <View style={{ gap: space.sm }}>
            {drop || isNew(unit) ? (
              <Row>
                {drop ? <PhotoBadge label={`BAJÓ ${money(drop.diff, unit.currency)}`} tone="success" icon="arrow-down" /> : null}
                {isNew(unit) ? <PhotoBadge label="NUEVO INGRESO" /> : null}
              </Row>
            ) : null}
            <View>
              <T variant="title">{title}</T>
              {unit.version ? <T tone="muted">{unit.version}</T> : null}
            </View>
            <View style={{ marginTop: space.sm }}>
              {price.mainLabel ? <T variant="micro" tone="faint">{price.mainLabel.toUpperCase()}</T> : null}
              <T variant="display">{price.main}</T>
              {price.secondary ? <T tone="muted">{price.secondary}</T> : null}
              {drop ? <T variant="caption" tone="success">Cuando la guardaste costaba {money(drop.before, unit.currency)}</T> : null}
            </View>
          </View>

          <SpecGrid specs={specs} />

          <ListGroup>
            <ListRow
              icon="swap-horizontal"
              title="Entregá tu usado"
              subtitle="Cotizalo desde la app como parte de pago"
              onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion", unidad: `${title}${unit.year_label ? ` ${unit.year_label}` : ""}` } })}
            />
            {!isFavorite(unit.id) ? (
              <ListRow icon="notifications-outline" title="Avisame si baja de precio" subtitle="La guardamos en tus favoritos" onPress={() => void toggle(unit)} />
            ) : (
              <ListRow icon="heart" iconTone="accent" title="Está en tus favoritos" subtitle="Te avisamos si baja de precio" onPress={() => router.push("/favoritos")} />
            )}
            {SUCURSALES.length ? <ListRow icon="location-outline" title="Vení a verla" subtitle="Direcciones y horarios" onPress={() => router.push("/sucursales")} /> : null}
          </ListGroup>

          <Notice>{error}</Notice>
          {asked ? <Notice tone="success">Ya nos dejaste tu interés por esta unidad. Un vendedor te va a contactar.</Notice> : null}

          {similar.length ? (
            <Section title="También te puede interesar">
              <FlatList
                horizontal
                data={similar}
                keyExtractor={(i) => i.id}
                renderItem={({ item: other }) => <CatalogMini item={other} width={200} />}
                ItemSeparatorComponent={() => <View style={{ width: space.lg }} />}
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -space.xl }}
                contentContainerStyle={{ paddingHorizontal: space.xl }}
              />
            </Section>
          ) : null}
        </View>
      </ScrollView>
      {top}
      <StickyBar>
        {canWhatsApp() ? (
          <Button
            variant="secondary"
            icon="logo-whatsapp"
            title="WhatsApp"
            style={{ flex: 1 }}
            onPress={() => void openWhatsApp(`Hola, me interesa el ${title}${unit.year_label ? ` ${unit.year_label}` : ""}${unit.version ? ` ${unit.version}` : ""} que vi en Mi JD (${price.main}).`)}
          />
        ) : null}
        <Button
          title={asked ? "Ya consultaste" : "Me interesa"}
          icon={asked ? "checkmark" : undefined}
          disabled={Boolean(asked)}
          loading={sending}
          style={{ flex: canWhatsApp() ? 1.4 : 1 }}
          onPress={() => void interested()}
        />
      </StickyBar>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: "absolute", left: space.lg, right: space.lg, flexDirection: "row", justifyContent: "space-between" },
  grid: { flexDirection: "row", flexWrap: "wrap", padding: space.lg, rowGap: space.lg, columnGap: 0 },
  spec: { width: "50%", flexDirection: "row", gap: space.md, alignItems: "flex-start", paddingRight: space.md },
});
