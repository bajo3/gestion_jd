import { useMemo } from "react";
import { FlatList, Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor, serviceStatus } from "@/lib/reminders";
import { useCatalog, isNew } from "@/lib/catalog";
import { dateShort, greeting, km, relative, REQUEST_LABELS, vehicleName } from "@/lib/format";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { ReminderCard } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { ServiceRing } from "@/components/ServiceRing";
import { CarStats } from "@/components/CarStats";
import { Glow } from "@/components/Glow";
import { CatalogMini } from "@/components/CatalogCard";
import { Plate } from "@/components/Plate";
import { Button, EmptyState, IconButton, ListGroup, ListRow, Notice, Pill, Row, Section, Skeleton, T, Screen, type IconName } from "@/components/ui";
import { FadeIn, PressScale } from "@/components/motion";
import { color, radius, space } from "@/theme";
import { UpdateBanner } from "@/components/UpdateBanner";

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <View style={styles.quick}>
      <PressScale label={label} onPress={onPress} scaleTo={0.92}>
        <LinearGradient colors={["#24161B", color.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickIcon}>
          <Ionicons name={icon} size={23} color={color.accent} />
        </LinearGradient>
      </PressScale>
      <T variant="caption" center numberOfLines={2}>{label}</T>
    </View>
  );
}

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
        <View>
          <T variant="label" tone="muted">{greeting()}</T>
          <T variant="display">{firstName ? `Hola, ${firstName}` : "Hola"}</T>
        </View>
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
                  <T variant="micro" tone="faint">TU AUTO</T>
                  <T variant="headline" numberOfLines={2}>{vehicleName(vehicle)}</T>
                  {kmNow ? <T tone="muted">{km(kmNow)}</T> : null}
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

      <FadeIn delay={160} style={styles.quickRow}>
        {vehicle ? (
          <QuickAction icon="speedometer-outline" label="Actualizar km" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })} />
        ) : null}
        {vehicle ? (
          <QuickAction icon="construct-outline" label="Cargar service" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })} />
        ) : null}
        <QuickAction icon="pricetag-outline" label="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <QuickAction icon="chatbubble-ellipses-outline" label="Hacer una consulta" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
      </FadeIn>

      <FadeIn delay={200}>
        <PressScale label="Dejar mi auto en consignación" onPress={() => router.push("/consignar")} scaleTo={0.98}>
          <LinearGradient colors={[color.brandSoft, color.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.consign}>
            <View style={styles.consignIcon}>
              <Ionicons name="storefront-outline" size={22} color={color.onBrand} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="bodyStrong">Vendé tu auto con nosotros</T>
              <T variant="caption" tone="muted">Consignación digital: subí fotos y datos, y lo publicamos en el catálogo.</T>
            </View>
            <Ionicons name="chevron-forward" size={20} color={color.textMuted} />
          </LinearGradient>
        </PressScale>
      </FadeIn>

      {reminders.length ? (
        <FadeIn delay={220}>
        <Section title="Para tener en cuenta">
          {reminders.map((r) => <ReminderCard key={r.id} reminder={r} />)}
        </Section>
        </FadeIn>
      ) : null}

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
              renderItem={({ item }) => <CatalogMini item={item} />}
              ItemSeparatorComponent={() => <View style={{ width: space.lg }} />}
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -space.xl }}
              contentContainerStyle={{ paddingHorizontal: space.xl }}
            />
          )}
        </Section>
        </FadeIn>
      ) : null}

      {canWhatsApp() ? (
        <ListGroup>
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
        </ListGroup>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { width: 124, height: 36 },
  hero: { borderRadius: radius.lg + 4, padding: space.xl, gap: space.xl, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(236,24,83,0.32)" },
  dot: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: color.brand, borderWidth: 2, borderColor: color.elevated },
  inlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand },
  consign: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: color.brandGlow },
  consignIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: color.brand, alignItems: "center", justifyContent: "center" },
  quickRow: { flexDirection: "row", justifyContent: "space-between", gap: space.sm },
  quick: { flex: 1, alignItems: "center", gap: space.sm, maxWidth: 96 },
  quickIcon: { width: 58, height: 58, borderRadius: radius.lg + 2, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(242,61,109,0.22)" },
});
