import { useEffect, useState } from "react";
import { Image, Platform, Switch, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useSession } from "@/lib/session";
import { AGENCIA } from "@/lib/config";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { authenticate, biometricSupport, isBiometricEnabled, setBiometricEnabled, type BiometricSupport } from "@/lib/biometrics";
import { toast } from "@/components/Toast";
import { Avatar, ListGroup, ListRow, Row, Screen, Section, T } from "@/components/ui";
import { color, space } from "@/theme";

async function logout(signOut: () => Promise<void>) {
  if (Platform.OS !== "web") {
    const { unregisterPush } = await import("@/lib/push");
    await unregisterPush().catch(() => undefined);
  }
  await signOut();
}

/** Activar o desactivar la entrada con huella / Face ID (solo si el celular la tiene configurada). */
function BiometricRow() {
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    void Promise.all([biometricSupport(), isBiometricEnabled()]).then(([s, enabled]) => {
      setSupport(s);
      setOn(enabled);
    });
  }, []);

  if (!support?.available) return null;

  async function toggle(next: boolean) {
    // Para activarla se confirma con la huella, asi queda claro que anda en este celular.
    if (next && !(await authenticate(`Confirmá tu ${support!.label}`))) return;
    await setBiometricEnabled(next);
    setOn(next);
    toast(next ? `Vas a entrar con tu ${support!.label}.` : `Ya no se pide la ${support!.label} al entrar.`);
  }

  const title = `Entrar con ${support.label}`;
  return (
    <ListRow
      icon={support.icon}
      title={title}
      subtitle="Se pide al abrir la app"
      chevron={false}
      onPress={() => void toggle(!on)}
      right={
        <Switch
          value={on}
          onValueChange={(v) => void toggle(v)}
          trackColor={{ false: color.line, true: color.brand }}
          thumbColor={color.onBrand}
          accessibilityLabel={title}
        />
      }
    />
  );
}

export default function Cuenta() {
  const { me, signOut, unread } = useSession();
  const client = me?.client;
  const favorites = me?.favorites.length ?? 0;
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

      <Section title="Lo tuyo">
        <ListGroup>
          <ListRow icon="notifications-outline" title="Recordatorios" subtitle="Service, VTV, cuotas" onPress={() => router.push("/recordatorios")} />
          <ListRow icon="heart-outline" title="Favoritos" value={favorites ? String(favorites) : undefined} onPress={() => router.push("/favoritos")} />
          <ListRow icon="chatbubbles-outline" title="Mis consultas" value={unread.length ? `${unread.length} ${unread.length === 1 ? "nueva" : "nuevas"}` : undefined} onPress={() => router.navigate("/(tabs)/consultas")} />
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

      <Section title="Seguridad">
        <ListGroup>
          <BiometricRow />
          <ListRow icon="key-outline" title="Cambiar contraseña" onPress={() => router.push("/password")} />
          <ListRow icon="log-out-outline" iconTone="danger" title="Cerrar sesión" chevron={false} onPress={() => void logout(signOut)} />
        </ListGroup>
      </Section>

      <View style={{ alignItems: "center", gap: space.sm, paddingTop: space.md }}>
        <Image source={require("../../../assets/logo-dark.png")} style={{ width: 120, height: 35, opacity: 0.85 }} resizeMode="contain" accessibilityLabel={AGENCIA.nombre} />
        <T variant="caption" tone="faint">Mi JD {Constants.expoConfig?.version ?? ""}</T>
      </View>
    </Screen>
  );
}
