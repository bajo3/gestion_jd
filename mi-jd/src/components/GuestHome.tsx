import { useMemo } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brandLabel, isNew, sortCatalog, useCatalog } from "@/lib/catalog";
import { useSession } from "@/lib/session";
import { useRecent } from "@/lib/lists";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { SUCURSALES } from "@/lib/config";
import { color, radius, space } from "@/theme";
import { CatalogCarousel } from "./CatalogCarousel";
import { FadeIn } from "./motion";
import { OfflineNotice } from "./OfflineNotice";
import { UpdateBanner } from "./UpdateBanner";
import { Button, Chip, ChipRow, ListGroup, ListRow, Notice, Row, Screen, Section, Surface, T } from "./ui";

const MAX_BRANDS = 8;

/** Inicio sin cuenta: los autos primero, y cómo entrar si ya es cliente. */
export function GuestHome() {
  const { refresh } = useSession();
  const { items, loading, error, reload } = useCatalog();
  const recent = useRecent();
  const newest = useMemo(() => sortCatalog(items, "ingreso").slice(0, 8), [items]);
  const seen = useMemo(() => recent.map((id) => items.find((i) => i.id === id)).filter((i) => i !== undefined), [recent, items]);
  // Las marcas con más unidades: un toque y está filtrado.
  const brands = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of items) if (i.brand) count.set(i.brand, (count.get(i.brand) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_BRANDS).map(([b]) => b);
  }, [items]);

  return (
    <Screen refreshing={loading && items.length > 0} onRefresh={() => void Promise.all([refresh(), reload()])}>
      <FadeIn style={{ gap: space.xl, paddingTop: space.xs }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Image source={require("../../assets/logo-dark.png")} style={{ width: 124, height: 36 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
          <Button title="Ingresar" variant="secondary" size="md" onPress={() => router.push("/ingresar")} />
        </Row>
        <T variant="display">Encontrá tu próximo auto.</T>
      </FadeIn>

      <UpdateBanner />
      <OfflineNotice />
      <Notice>{error}</Notice>

      <View style={{ gap: space.md }}>
        <Pressable onPress={() => router.navigate("/(tabs)/catalogo")} accessibilityRole="button" accessibilityLabel="Buscar en el catálogo" style={({ pressed }) => [styles.search, pressed && { backgroundColor: color.elevated }]}>
          <Ionicons name="search" size={18} color={color.textFaint} />
          <T tone="muted">{items.length ? `Buscá entre ${items.length} unidades` : "Buscá marca, modelo o año"}</T>
        </Pressable>
        {brands.length > 1 ? (
          <View style={{ marginRight: -space.xl }}>
            <ChipRow>
              {brands.map((b) => <Chip key={b} label={brandLabel(b)} onPress={() => router.navigate({ pathname: "/(tabs)/catalogo", params: { q: "", marca: b } })} />)}
            </ChipRow>
          </View>
        ) : null}
      </View>

      <Section title={newest.some(isNew) ? "Recién ingresados" : "Unidades disponibles"} action="Ver todo" onAction={() => router.navigate("/(tabs)/catalogo")}>
        <CatalogCarousel items={newest} loading={loading} heart />
      </Section>

      {seen.length ? (
        <Section title="Los que miraste">
          <CatalogCarousel items={seen} width={168} />
        </Section>
      ) : null}

      <Surface style={{ gap: space.md, padding: space.xl }}>
        <View style={{ gap: 2 }}>
          <T variant="headline">¿Ya compraste con nosotros?</T>
          <T tone="muted">Con tu cuenta tenés la libreta del auto, los avisos de service y tus consultas.</T>
        </View>
        <Row gap={space.md}>
          <Button size="md" title="Ingresar" style={{ flex: 1 }} onPress={() => router.push("/ingresar")} />
          <Button size="md" variant="secondary" title="Tengo un código" style={{ flex: 1 }} onPress={() => router.push("/activar")} />
        </Row>
      </Surface>

      <ListGroup>
        <ListRow icon="call-outline" iconTone="accent" title="Que me llame un vendedor" subtitle="Contanos qué buscás y te contactamos" onPress={() => router.push("/contacto")} />
        <ListRow
          icon="storefront-outline"
          title="Vendé o entregá tu usado"
          subtitle="Lo tasamos y te decimos cuánto vale"
          onPress={() => router.push({ pathname: "/contacto", params: { mensaje: "Quiero vender o entregar mi auto. Es un " } })}
        />
        {canWhatsApp() ? <ListRow icon="logo-whatsapp" iconTone="success" title="Hablá con la agencia" subtitle="Te contestamos por WhatsApp" onPress={() => void openWhatsApp("Hola, les escribo desde Mi JD.")} /> : null}
        {SUCURSALES.length ? <ListRow icon="location-outline" title="Sucursales y horarios" onPress={() => router.push("/sucursales")} /> : null}
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface },
});
