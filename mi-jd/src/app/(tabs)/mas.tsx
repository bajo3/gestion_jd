import { useEffect, useState } from "react";
import { Image, Platform, Share, StyleSheet, Switch, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useSession } from "@/lib/session";
import { usePush } from "@/lib/usePush";
import { AGENCIA, SUCURSALES } from "@/lib/config";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { authenticate, biometricSupport, isBiometricEnabled, markOffered, setBiometricEnabled, type Biometric } from "@/lib/biometric";
import { haptic } from "@/lib/haptics";
import { toast } from "@/components/Toast";
import { PressScale } from "@/components/motion";
import { Avatar, Button, ListGroup, ListRow, Row, Screen, Section, T } from "@/components/ui";
import { color, radius, space } from "@/theme";

async function logout(signOut: () => Promise<void>) {
  if (Platform.OS !== "web") {
    const { unregisterPush } = await import("@/lib/push");
    await unregisterPush().catch(() => undefined);
  }
  await signOut();
}

/** Huella / Face ID: solo aparece si el celular la tiene configurada. */
function useBiometricSetting() {
  const [bio, setBio] = useState<Biometric | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    void Promise.all([biometricSupport(), isBiometricEnabled()]).then(([support, enabled]) => {
      setBio(support);
      setOn(enabled);
    });
  }, []);
  async function toggle(next: boolean) {
    if (!bio) return;
    if (next && !(await authenticate(`Confirmá tu ${bio.name}`))) return;
    await setBiometricEnabled(next);
    await markOffered();
    setOn(next);
    haptic.success();
    toast(next ? `Listo: al abrir Mi JD te vamos a pedir tu ${bio.name}.` : `Ya no te pedimos la ${bio.name} para entrar.`);
  }
  return { bio, on, toggle };
}

/** Mensaje para recomendar la agencia; si hay WhatsApp, va el link directo. */
async function recommend(name: string) {
  const first = name.split(/\s+/)[0] ?? "";
  const wa = AGENCIA.whatsapp ? `https://wa.me/${AGENCIA.whatsapp}?text=${encodeURIComponent(`Hola, vengo recomendado por ${first || "un cliente"}.`)}` : "";
  const message = [
    `Te recomiendo ${AGENCIA.nombre}: compré mi auto ahí y lo sigo todo desde su app, Mi JD.`,
    wa ? `Si estás buscando auto, escribiles: ${wa}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const result = await Share.share({ message }).catch(() => null);
  if (result?.action === Share.sharedAction) {
    haptic.success();
    toast("¡Gracias por recomendarnos!");
  }
}

function Recommend({ name }: { name: string }) {
  return (
    <PressScale label="Recomendá Jesús Díaz" onPress={() => void recommend(name)} scaleTo={0.98}>
      <LinearGradient colors={["#43101F", "#1F1218", color.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.recommend}>
        <View style={styles.recommendIcon}>
          <Ionicons name="gift-outline" size={22} color={color.onBrand} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyStrong">¿Conocés a alguien que busca auto?</T>
          <T variant="caption" tone="muted">Recomendanos con un mensaje. Le llega el WhatsApp de la agencia.</T>
        </View>
        <Ionicons name="share-social-outline" size={20} color={color.accent} />
      </LinearGradient>
    </PressScale>
  );
}

function Footer() {
  return (
    <View style={{ alignItems: "center", gap: space.sm, paddingTop: space.md }}>
      <Image source={require("../../../assets/logo-dark.png")} style={{ width: 120, height: 35, opacity: 0.85 }} resizeMode="contain" accessibilityLabel={AGENCIA.nombre} />
      <T variant="caption" tone="faint">Mi JD {Constants.expoConfig?.version ?? ""} · beta</T>
    </View>
  );
}

/** Notificaciones: activarlas, o ver que ya están. */
function PushRow({ state, enable }: ReturnType<typeof usePush>) {
  if (state === "on") return <ListRow icon="notifications-outline" iconTone="success" title="Notificaciones" subtitle="Service, VTV, cuota y respuestas" value="Activadas" />;
  return (
    <ListRow
      icon="notifications-off-outline"
      iconTone="warning"
      title="Activar notificaciones"
      subtitle={state === "blocked" ? "Están apagadas: se activan en los ajustes del celular" : "Para avisarte del service, la VTV y las respuestas"}
      onPress={() => void enable()}
    />
  );
}

export default function Cuenta() {
  const { signedIn } = useSession();
  return signedIn ? <ClientAccount /> : <GuestAccount />;
}

function GuestAccount() {
  const { favorites } = useSession();
  return (
    <Screen>
      <View style={{ gap: space.lg, paddingTop: space.sm }}>
        <View style={{ gap: space.xs }}>
          <T variant="title">Todavía no ingresaste</T>
          <T tone="muted">Si ya compraste con nosotros, entrá con tu cuenta y tenés la libreta del auto, los avisos y tus consultas.</T>
        </View>
        <Row gap={space.md}>
          <Button size="md" title="Ingresar" style={{ flex: 1 }} onPress={() => router.push("/ingresar")} />
          <Button size="md" variant="secondary" title="Tengo un código" style={{ flex: 1 }} onPress={() => router.push("/activar")} />
        </Row>
      </View>

      <ListGroup>
        <ListRow icon="heart-outline" title="Favoritos" subtitle="Quedan guardados en este celular" value={favorites.length ? String(favorites.length) : undefined} onPress={() => router.push("/favoritos")} />
        <ListRow icon="call-outline" title="Que me llame un vendedor" onPress={() => router.push("/contacto")} />
        {canWhatsApp() ? <ListRow icon="logo-whatsapp" iconTone="success" title="Escribinos por WhatsApp" onPress={() => void openWhatsApp("Hola, les escribo desde Mi JD.")} /> : null}
        {SUCURSALES.length ? <ListRow icon="location-outline" title="Sucursales y horarios" onPress={() => router.push("/sucursales")} /> : null}
      </ListGroup>

      <Footer />
    </Screen>
  );
}

function ClientAccount() {
  const { me, signOut, unread } = useSession();
  const biometric = useBiometricSetting();
  const push = usePush();
  const client = me?.client;
  const favorites = me?.favorites.length ?? 0;
  const searches = me?.busquedas?.length ?? 0;
  const contact = [client?.celular || client?.telefono, client?.email].filter(Boolean).join(" · ");

  return (
    <Screen>
      <Row gap={space.lg} style={{ paddingTop: space.sm }}>
        <Avatar name={client?.nombre ?? ""} size={64} />
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="headline" numberOfLines={2}>{client?.nombre ?? "Mi cuenta"}</T>
          {client?.dni ? <T variant="caption" tone="muted">DNI {client.dni}</T> : null}
          {contact ? <T variant="caption" tone="faint" numberOfLines={1}>{contact}</T> : null}
        </View>
      </Row>

      <Recommend name={client?.nombre ?? ""} />

      <Section title="Lo tuyo">
        <ListGroup>
          <ListRow icon="alarm-outline" title="Recordatorios" subtitle="Service, VTV, cuotas" onPress={() => router.push("/recordatorios")} />
          <ListRow icon="heart-outline" title="Favoritos" value={favorites ? String(favorites) : undefined} onPress={() => router.push("/favoritos")} />
          <ListRow icon="notifications-circle-outline" title="Búsquedas guardadas" subtitle="Te avisamos cuando entra un auto así" value={searches ? String(searches) : undefined} onPress={() => router.push("/busquedas")} />
          <ListRow icon="chatbubbles-outline" title="Mis consultas" value={unread.length ? `${unread.length} ${unread.length === 1 ? "nueva" : "nuevas"}` : undefined} onPress={() => router.navigate("/(tabs)/consultas")} />
          {push.state && push.state !== "unavailable" ? <PushRow {...push} /> : null}
        </ListGroup>
      </Section>

      <Section title="La agencia">
        <ListGroup>
          <ListRow icon="location-outline" title="Sucursales y horarios" onPress={() => router.push("/sucursales")} />
          {canWhatsApp() ? (
            <ListRow icon="logo-whatsapp" iconTone="success" title="Escribinos por WhatsApp" onPress={() => void openWhatsApp("Hola, les escribo desde Mi JD.")} />
          ) : null}
          <ListRow icon="pricetag-outline" title="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
          <ListRow icon="storefront-outline" title="Dejar mi auto en consignación" subtitle="Lo publicamos en el catálogo" onPress={() => router.push("/consignar")} />
        </ListGroup>
      </Section>

      <Section title="Mi JD está en beta">
        <ListGroup>
          <ListRow icon="bug-outline" iconTone="accent" title="Reportar un problema" subtitle="Si algo no anda o se ve raro, contanos" onPress={() => router.push("/reportar")} />
        </ListGroup>
      </Section>

      <Section title="Seguridad">
        <ListGroup>
          {biometric.bio ? (
            <ListRow
              icon={biometric.bio.icon}
              title={`Entrar con ${biometric.bio.name}`}
              subtitle="Te la pedimos al abrir la app"
              onPress={() => void biometric.toggle(!biometric.on)}
              chevron={false}
              right={
                <Switch
                  value={biometric.on}
                  onValueChange={(next) => void biometric.toggle(next)}
                  trackColor={{ true: color.brand, false: color.line }}
                  thumbColor={color.onBrand}
                  accessibilityLabel={`Entrar con ${biometric.bio.name}`}
                />
              }
            />
          ) : null}
          <ListRow icon="key-outline" title="Cambiar contraseña" onPress={() => router.push("/password")} />
          <ListRow icon="log-out-outline" iconTone="danger" title="Cerrar sesión" chevron={false} onPress={() => void logout(signOut)} />
        </ListGroup>
      </Section>

      <Footer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  recommend: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.brandGlow,
  },
  recommendIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: color.brand, alignItems: "center", justifyContent: "center" },
});
