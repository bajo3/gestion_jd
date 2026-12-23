import { useMemo, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor, serviceStatus } from "@/lib/reminders";
import { isNew, sortCatalog, useCatalog } from "@/lib/catalog";
import { dateShort, greeting, km, relative, REQUEST_LABELS, vehicleName } from "@/lib/format";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { useRecent } from "@/lib/lists";
import type { Vehicle } from "@/lib/types";
import { ActionTile } from "@/components/ActionTile";
import { reminderIcon } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { ServiceRing } from "@/components/ServiceRing";
import { useCarPhoto } from "@/components/CarPhoto";
import { Glow } from "@/components/Glow";
import { CatalogCarousel } from "@/components/CatalogCarousel";
import { GuestHome } from "@/components/GuestHome";
import { OfflineNotice } from "@/components/OfflineNotice";
import { Photo } from "@/components/Photo";
import { Plate } from "@/components/Plate";
import { Button, Chip, EmptyState, IconButton, ListGroup, ListRow, Notice, Pill, Row, Section, Skeleton, T, Screen } from "@/components/ui";
import { FadeIn, PressScale } from "@/components/motion";
import { color, radius, space } from "@/theme";
import { UpdateBanner } from "@/components/UpdateBanner";

const PILL = {
  ok: { label: "AL DÍA", tone: "success" },
  pronto: { label: "SE ACERCA", tone: "warning" },
  vencido: { label: "VENCIDO", tone: "danger" },
} as const;

/** Mas de esto y el catalogo queda muy abajo; el resto esta en Recordatorios. */
const MAX_REMINDERS = 2;

export default function Inicio() {
  const { signedIn } = useSession();
  return signedIn ? <ClientHome /> : <GuestHome />;
}

/** El auto del cliente: foto, patente y cuanto falta para el service. */
function CarHero({ vehicle, onPhoto, photoBusy }: { vehicle: Vehicle; onPhoto: () => void; photoBusy: boolean }) {
  const kmNow = currentKm(vehicle);
  const status = serviceStatus(vehicle);
  const due = status ? [dateShort(status.dueDate), status.dueKm !== null ? km(status.dueKm) : ""].filter(Boolean).join(" o ") : "";
  const hasPhoto = Boolean(vehicle.photo_url);
  const title = (
    <Row style={[{ justifyContent: "space-between", alignItems: hasPhoto ? "flex-end" : "flex-start" }, hasPhoto && styles.heroTitle]}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="headline" numberOfLines={2}>{vehicleName({ brand: vehicle.brand, model: vehicle.model })}</T>
        <T variant="label" tone={hasPhoto ? "default" : "muted"}>{[vehicle.year, kmNow ? km(kmNow) : ""].filter(Boolean).join(" · ")}</T>
      </View>
      {vehicle.license_plate ? <Plate value={vehicle.license_plate} size="sm" /> : null}
    </Row>
  );
  return (
    <PressScale label="Ver mi auto" onPress={() => router.navigate("/(tabs)/auto")} scaleTo={0.985}>
      <LinearGradient colors={["#3A0E1C", "#1C1218", color.surface]} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.hero}>
        {hasPhoto ? (
          <View style={styles.heroPhoto}>
            <Photo uri={vehicle.photo_url!} cacheKey={vehicle.photo_key} style={StyleSheet.absoluteFill} priority="high" />
            <LinearGradient colors={["rgba(20,14,17,0)", "rgba(20,14,17,0.92)"]} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
            {title}
          </View>
        ) : (
          <>
            <Glow size={340} style={{ top: -190, right: -150 }} />
            {title}
          </>
        )}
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
        {!hasPhoto ? (
          <Button size="md" variant="ghost" icon="camera-outline" title={photoBusy ? "Subiendo la foto…" : "Ponele una foto a tu auto"} disabled={photoBusy} onPress={onPhoto} />
        ) : null}
      </LinearGradient>
    </PressScale>
  );
}

function ClientHome() {
  const { me, vehicle, loading, error, offlineSince, refresh, unread } = useSession();
  const catalog = useCatalog();
  const photo = useCarPhoto(vehicle);
  const [showSeen, setShowSeen] = useState(false);
  const firstName = me?.client?.nombre?.split(/\s+/)[0] ?? "";
  const all = vehicle ? remindersFor(vehicle) : [];
  // El service ya está en el auto de arriba.
  const reminders = all.filter((r) => r.action !== "service" && (r.level !== "info" || r.action === "km"));
  const urgent = all.some((r) => r.level !== "info");
  const latest = [...unread].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).at(0);

  const newest = useMemo(() => sortCatalog(catalog.items, "ingreso").slice(0, 8), [catalog.items]);
  const recent = useRecent();
  const seen = useMemo(() => recent.map((id) => catalog.items.find((i) => i.id === id)).filter((i) => i !== undefined), [recent, catalog.items]);
  const viewingSeen = showSeen && seen.length > 0;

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
      <OfflineNotice />
      {offlineSince ? null : <Notice>{error}</Notice>}

      {latest ? (
        <ListGroup>
          <ListRow
            icon="chatbubbles-outline"
            iconTone="success"
            title={unread.length > 1 ? `Tenés ${unread.length} respuestas nuevas` : "Te respondieron"}
            subtitle={`${REQUEST_LABELS[latest.tipo]} · ${relative(latest.updated_at)}: ${latest.respuesta}`}
            right={<View style={styles.inlineDot} />}
            onPress={() => (unread.length > 1 ? router.navigate("/(tabs)/consultas") : router.push({ pathname: "/consulta/[id]", params: { id: latest.id } }))}
          />
        </ListGroup>
      ) : null}

      <VehiclePicker />
      {vehicle ? (
        <FadeIn delay={80}>
          <CarHero vehicle={vehicle} onPhoto={photo.choose} photoBusy={photo.busy} />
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
            {reminders.slice(0, MAX_REMINDERS).map((r) => (
              <ListRow
                key={r.id}
                icon={reminderIcon(r)}
                iconTone={r.level === "vencido" ? "danger" : r.level === "pronto" ? "warning" : "default"}
                title={r.title}
                subtitle={r.detail}
                onPress={() => (r.action === "km" ? router.push({ pathname: "/registro", params: { vehicleId: r.vehicleId, tipo: "km" } }) : router.push("/recordatorios"))}
              />
            ))}
            {reminders.length > MAX_REMINDERS ? <ListRow title={`Ver los ${reminders.length} recordatorios`} onPress={() => router.push("/recordatorios")} /> : null}
          </ListGroup>
        </FadeIn>
      ) : null}

      <FadeIn delay={180} style={styles.quickRow}>
        {vehicle ? <ActionTile icon="speedometer-outline" title="Cargar km" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })} /> : null}
        {vehicle ? <ActionTile icon="construct-outline" title="Cargar service" onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })} /> : null}
        <ActionTile icon="pricetag-outline" title="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <ActionTile icon="chatbubble-ellipses-outline" title="Hacer consulta" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
      </FadeIn>

      {newest.length || catalog.loading ? (
        <FadeIn delay={260}>
          <Section title="Autos en la agencia" action="Ver todo" onAction={() => router.navigate("/(tabs)/catalogo")}>
            {seen.length ? (
              <Row gap={space.sm}>
                <Chip label={newest.some(isNew) ? "Recién ingresados" : "Disponibles"} active={!viewingSeen} onPress={() => setShowSeen(false)} />
                <Chip label="Los que miraste" active={viewingSeen} onPress={() => setShowSeen(true)} />
              </Row>
            ) : null}
            <CatalogCarousel key={viewingSeen ? "vistos" : "nuevos"} items={viewingSeen ? seen : newest} loading={catalog.loading} heart />
          </Section>
        </FadeIn>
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
      {photo.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { width: 124, height: 36 },
  hero: { borderRadius: radius.lg + 4, padding: space.xl, gap: space.xl, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(236,24,83,0.32)" },
  // La foto llega hasta los bordes de la tarjeta y el nombre se apoya sobre ella.
  heroPhoto: { height: 200, marginTop: -space.xl, marginHorizontal: -space.xl, overflow: "hidden", justifyContent: "flex-end" },
  heroTitle: { paddingHorizontal: space.xl, paddingBottom: space.md },
  dot: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: color.brand, borderWidth: 2, borderColor: color.elevated },
  inlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand },
  quickRow: { flexDirection: "row", gap: space.sm },
});
