import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor } from "@/lib/reminders";
import { useCatalog, isNew } from "@/lib/catalog";
import { greeting, km, relative, REQUEST_LABELS, vehicleName } from "@/lib/format";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { ReminderCard } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { ServiceProgress } from "@/components/ServiceProgress";
import { CatalogMini } from "@/components/CatalogCard";
import { Plate } from "@/components/Plate";
import { EmptyState, IconButton, ListGroup, ListRow, Notice, Row, Section, Skeleton, Surface, T, Screen, type IconName } from "@/components/ui";
import { color, radius, space } from "@/theme";

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.quick, pressed && { opacity: 0.7 }]}>
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={22} color={color.text} />
      </View>
      <T variant="caption" center numberOfLines={2}>{label}</T>
    </Pressable>
  );
}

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

  return (
    <Screen refreshing={loading} onRefresh={() => void Promise.all([refresh(), catalog.reload()])}>
      <Row style={{ justifyContent: "space-between", paddingTop: space.sm }}>
        <View style={{ flex: 1 }}>
          <T variant="label" tone="muted">{greeting()}</T>
          <T variant="title">{firstName || "Mi JD"}</T>
        </View>
        <View>
          <IconButton icon="notifications-outline" label="Recordatorios" onPress={() => router.push("/recordatorios")} />
          {urgent ? <View style={styles.dot} /> : null}
        </View>
      </Row>

      <Notice>{error}</Notice>
      <VehiclePicker />

      {vehicle ? (
        <Surface onPress={() => router.navigate("/(tabs)/auto")} accessibilityLabel="Ver mi auto" style={{ padding: space.xl, gap: space.lg }}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="micro" tone="faint">TU AUTO</T>
              <T variant="headline" numberOfLines={2}>{vehicleName(vehicle)}</T>
              {kmNow ? <T tone="muted">{km(kmNow)}</T> : null}
            </View>
            {vehicle.license_plate ? <Plate value={vehicle.license_plate} size="sm" /> : null}
          </Row>
          <ServiceProgress vehicle={vehicle} />
        </Surface>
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

      <View style={styles.quickRow}>
        {vehicle ? (
          <QuickAction icon="speedometer-outline" label="Actualizar km" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })} />
        ) : null}
        {vehicle ? (
          <QuickAction icon="construct-outline" label="Cargar service" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })} />
        ) : null}
        <QuickAction icon="pricetag-outline" label="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <QuickAction icon="chatbubble-ellipses-outline" label="Hacer una consulta" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
      </View>

      {reminders.length ? (
        <Section title="Para tener en cuenta">
          {reminders.map((r) => <ReminderCard key={r.id} reminder={r} />)}
        </Section>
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
  dot: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: color.accent, borderWidth: 2, borderColor: color.elevated },
  inlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.accent },
  quickRow: { flexDirection: "row", justifyContent: "space-between", gap: space.sm },
  quick: { flex: 1, alignItems: "center", gap: space.sm, maxWidth: 96 },
  quickIcon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" },
});
