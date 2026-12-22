import { useMemo } from "react";
import { FlatList, Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor, serviceStatus } from "@/lib/reminders";
import { useCatalog, isNew } from "@/lib/catalog";
import { dateShort, greeting, km, relative, REQUEST_LABELS, vehicleName } from "@/lib/format";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { useRecent } from "@/lib/lists";
import { ActionTile } from "@/components/ActionTile";
import { reminderIcon } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { ServiceRing } from "@/components/ServiceRing";
import { CarStats } from "@/components/CarStats";
import { Glow } from "@/components/Glow";
import { CatalogMini } from "@/components/CatalogCard";
import { Plate } from "@/components/Plate";
import { Button, EmptyState, IconButton, ListGroup, ListRow, Notice, Pill, Row, Section, Skeleton, T, Screen } from "@/components/ui";
import { FadeIn, PressScale } from "@/components/motion";
import { color, radius, space } from "@/theme";
import { UpdateBanner } from "@/components/UpdateBanner";

const PILL = {
  ok: { label: "AL DÍA", tone: "success" },
  pronto: { label: "SE ACERCA", tone: "warning" },
  vencido: { label: "VENCIDO", tone: "danger" },
} as const;

export default function Inicio() {
  const { me, vehicle, loading, error, refresh, unread } = useSession();
  const catalog = useCatalog();
  const firstName = me?.client?.nombre?.split(/\s+/)[0] ?? "";
  const reminders = vehicle ? remindersFor(vehicle).filter((r) => r.action !== "service" && (r.level !== "info" || r.action === "km")) : [];
  const urgent = vehicle ? remindersFor(vehicle).some((r) => r.level !== "info") : false;
  const answered = (me?.requests ?? []).filter((r) => r.respuesta).slice(0, 2);
  const unreadIds = new Set(unread.map((r) => r.id));

  const fresh = useMemo(() => {
    const withDate = catalog.items.filter((i) => i.created_at);
    const list = withDate.length ? [...withDate].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) : catalog.items;
    return list.slice(0, 8);
  }, [catalog.items]);
  const anyNew = fresh.some(isNew);
  const recent = useRecent();
  const seen = useMemo(() => recent.map((id) => catalog.items.find((i) => i.id === id)).filter((i) => i !== undefined), [recent, catalog.items]);
  const kmNow = vehicle ? currentKm(vehicle) : null;
  const status = vehicle ? serviceStatus(vehicle) : null;
  const due = status ? [dateShort(status.dueDate), status.dueKm !== null ? km(status.dueKm) : ""].filter(Boolean).join(" o ") : "";

  return (
    <Screen refreshing={loading} onRefresh={() => void Promise.all([refresh(), catalog.reload()])}>
      <FadeIn style={{ gap: space.xl, paddingTop: space.xs }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Image source={require("../../../assets/logo-dark.png")} style={styles.logo} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
          <View>
            <IconButton icon="notifications-outline" label="Recordatorios" onPress={() => router.push("/recordatorios")} />
            {urgent ? <View style={styles.dot} /> : null}
          </View>
        </Row>
        <T variant="title">{firstName ? `${greeting()}, ${firstName}` : greeting()}</T>
      </FadeIn>

      <UpdateBanner />
      <Notice>{error}</Notice>
      <VehiclePicker />

      {vehicle ? (
        <FadeIn delay={80} style={{ gap: space.md }}>
          <PressScale label="Ver mi auto" onPress={() => router.navigate("/(tabs)/auto")} scaleTo={0.985}>
            <LinearGradient colors={["#3A0E1C", "#1C1218", color.surface]} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.hero}>
              <Glow size={340} style={{ top: -190, right: -150 }} />
              <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="headline" numberOfLines={2}>{vehicleName({ brand: vehicle.brand, model: vehicle.model })}</T>
                  <T variant="label" tone="muted">{[vehicle.year, kmNow ? km(kmNow) : ""].filter(Boolean).join(" · ")}</T>
                </View>
                {vehicle.license_plate ? <Plate value={vehicle.license_plate} size="sm" /> : null}
              </Row>
              {status ? (
                <Row gap={space.lg} style={{ alignItems: "center" }}>
                  <ServiceRing status={status} size={118} />
                  <View style={{ flex: 1, gap: space.xs, alignItems: "flex-start" }}>
                    <Pill label={PILL[status.level].label} tone={PILL[status.level].tone} />
                    <T variant="label" tone="muted">{status.title}</T>
                    <T variant="label">{status.detail}</T>
                    <T variant="caption" tone="faint">Hasta el {due}</T>
                  </View>
                </Row>
              ) : null}
              {status && status.level !== "ok" ? (
                <Button
                  size="md"
                  icon="calendar-outline"
                  title="Pedir turno para el service"
                  onPress={() =>
                    router.push({
                      pathname: "/nueva-consulta",
                      params: { tipo: "postventa", mensaje: `Quiero pedir turno para el service${kmNow ? ` (tengo ${km(kmNow)})` : ""}.` },
                    })
                  }
                />
              ) : null}
            </LinearGradient>
          </PressScale>
          <CarStats vehicle={vehicle} />
        </FadeIn>
      ) : me ? (
        <EmptyState
          icon="car-sport-outline"
          title="Todavía no hay autos en tu cuenta"
          text="Cuando retires tu auto, la agencia lo asocia y acá vas a ver su libreta y los avisos de service."
          action="Ver unidades disponibles"
          onAction={() => router.navigate("/(tabs)/catalogo")}
        />
      ) : (
        <Skeleton style={{ height: 210, borderRadius: radius.lg }} />
      )}

      {reminders.length ? (
        <FadeIn delay={140}>
          <ListGroup>
            {reminders.map((r) => (
              <ListRow
                key={r.id}
                icon={reminderIcon(r)}
                iconTone={r.level === "vencido" ? "danger" : r.level === "pronto" ? "warning" : "default"}
                title={r.title}
                subtitle={r.detail}
                onPress={() => (r.action === "km" ? router.push({ pathname: "/registro", params: { vehicleId: r.vehicleId, tipo: "km" } }) : router.push("/recordatorios"))}
              />
            ))}
          </ListGroup>
        </FadeIn>
      ) : null}

      <FadeIn delay={180} style={styles.quickRow}>
        {vehicle ? <ActionTile icon="speedometer-outline" title="Actualizar km" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })} /> : null}
        {vehicle ? <ActionTile icon="construct-outline" title="Cargar service" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })} /> : null}
        <ActionTile icon="pricetag-outline" title="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <ActionTile icon="chatbubble-ellipses-outline" title="Hacer consulta" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
      </FadeIn>

      {answered.length ? (
        <Section title="Te respondieron" action="Ver todas" onAction={() => router.navigate("/(tabs)/consultas")}>
          <ListGroup>
            {answered.map((r) => (
              <ListRow
                key={r.id}
                icon="chatbubbles-outline"
                title={r.respuesta ?? ""}
                subtitle={`${REQUEST_LABELS[r.tipo]} · ${relative(r.updated_at)}`}
                right={unreadIds.has(r.id) ? <View style={styles.inlineDot} /> : undefined}
                onPress={() => router.navigate("/(tabs)/consultas")}
              />
            ))}
          </ListGroup>
        </Section>
      ) : null}

      {fresh.length || catalog.loading ? (
        <FadeIn delay={260}>
        <Section title={anyNew ? "Recién ingresados" : "Unidades disponibles"} action="Ver todo" onAction={() => router.navigate("/(tabs)/catalogo")}>
          {catalog.loading && !fresh.length ? (
            <Row gap={space.lg}>
              <Skeleton style={{ width: 232, height: 158 }} />
              <Skeleton style={{ width: 232, height: 158 }} />
            </Row>
          ) : (
            <FlatList
              horizontal
              data={fresh}
              keyExtractor={(i) => i.id}
              renderItem={({ item }) => <CatalogMini item={item} width={264} heart />}
              ItemSeparatorComponent={() => <View style={{ width: space.lg }} />}
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -space.xl }}
              contentContainerStyle={{ paddingHorizontal: space.xl }}
            />
          )}
        </Section>
        </FadeIn>
      ) : null}

      {seen.length ? (
        <Section title="Seguí mirando">
          <FlatList
            horizontal
            data={seen}
            keyExtractor={(i) => i.id}
            renderItem={({ item }) => <CatalogMini item={item} width={168} />}
            ItemSeparatorComponent={() => <View style={{ width: space.md }} />}
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -space.xl }}
            contentContainerStyle={{ paddingHorizontal: space.xl }}
          />
        </Section>
      ) : null}

      <ListGroup>
        <ListRow icon="storefront-outline" iconTone="accent" title="Vendé tu auto con nosotros" subtitle="Subí fotos y datos, y lo publicamos en el catálogo" onPress={() => router.push("/consignar")} />
        {canWhatsApp() ? (
          <ListRow
            icon="logo-whatsapp"
            iconTone="success"
            title="Hablá con la agencia"
            subtitle="Te contestamos por WhatsApp"
            onPress={() =>
              void openWhatsApp(
                `Hola, soy ${me?.client?.nombre ?? ""}${vehicle ? ` (${vehicleName(vehicle)}${vehicle.license_plate ? ` ${vehicle.license_plate}` : ""})` : ""}. Les escribo desde Mi JD.`,
              )
            }
          />
        ) : null}
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { width: 124, height: 36 },
  hero: { borderRadius: radius.lg + 4, padding: space.xl, gap: space.xl, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(236,24,83,0.32)" },
  dot: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: color.brand, borderWidth: 2, borderColor: color.elevated },
  inlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand },
  quickRow: { flexDirection: "row", gap: space.sm },
});
