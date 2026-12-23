import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { fullTitle, photosOf, prices, useCatalog } from "@/lib/catalog";
import { haptic } from "@/lib/haptics";
import { addAsked } from "@/lib/lists";
import { storage } from "@/lib/storage";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { Photo } from "@/components/Photo";
import { Button, Field, Notice, Row, Screen, StickyBar, Surface, T } from "@/components/ui";
import { color, radius, space } from "@/theme";

const CONTACT_KEY = "mi-jd-contacto";

/** Consulta sin cuenta: nombre y teléfono, y la agencia lo llama. Entra al CRM como lead. */
export default function Contacto() {
  const params = useLocalSearchParams<{ unidad?: string; mensaje?: string }>();
  const { items } = useCatalog();
  const unit = params.unidad ? items.find((i) => i.id === params.unidad) : undefined;
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [mensaje, setMensaje] = useState(params.mensaje ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  // Si ya los dejó una vez, no los vuelve a escribir.
  useEffect(() => {
    void storage.get(CONTACT_KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as { nombre?: string; telefono?: string };
        setNombre((v) => v || saved.nombre || "");
        setTelefono((v) => v || saved.telefono || "");
      } catch {
        // Guardado roto: los escribe de nuevo.
      }
    });
  }, []);

  async function submit() {
    if (nombre.trim().length < 2) return setError("Decinos tu nombre.");
    if (telefono.replace(/\D/g, "").length < 8) return setError("Revisá el teléfono: poné también la característica.");
    if (!params.unidad && !mensaje.trim()) return setError("Contanos qué estás buscando.");
    setLoading(true);
    setError("");
    try {
      await api.contact({ nombre: nombre.trim(), telefono: telefono.trim(), mensaje: mensaje.trim(), price_list_id: params.unidad });
      haptic.success();
      if (params.unidad) addAsked(params.unidad);
      void storage.set(CONTACT_KEY, JSON.stringify({ nombre: nombre.trim(), telefono: telefono.trim() })).catch(() => undefined);
      setDone(true);
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setLoading(false);
    }
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/catalogo"));

  if (done) {
    return (
      <Screen edges={["bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", gap: space.lg }}>
        <View style={styles.check}>
          <Ionicons name="checkmark" size={36} color={color.success} />
        </View>
        <T variant="title" center>Listo, {nombre.trim().split(/\s+/)[0]}</T>
        <T tone="muted" center>{unit ? `Un vendedor te va a contactar por el ${fullTitle(unit)}.` : "Un vendedor te va a contactar."}</T>
        <View style={{ alignSelf: "stretch", gap: space.md, marginTop: space.lg }}>
          <Button title="Seguir mirando" onPress={close} />
        </View>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title="Quiero que me contacten" loading={loading} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        {unit ? (
          <Surface style={{ padding: space.md }}>
            <Row gap={space.md}>
              <Photo uri={photosOf(unit)[0]} style={{ width: 88, height: 64, borderRadius: radius.sm }} />
              <View style={{ flex: 1 }}>
                <T variant="bodyStrong" numberOfLines={2}>{fullTitle(unit)}</T>
                <T tone="muted">{prices(unit).main}</T>
              </View>
            </Row>
          </Surface>
        ) : null}
        <T tone="muted">Dejanos tu nombre y teléfono y te contacta un vendedor. No hace falta tener cuenta.</T>
        <Field label="Nombre" value={nombre} onChangeText={setNombre} autoComplete="name" maxLength={80} />
        <Field label="Teléfono con característica" value={telefono} onChangeText={setTelefono} keyboardType="phone-pad" autoComplete="tel" placeholder="Ej: 2494 555123" maxLength={40} />
        <Field
          label={params.unidad ? "Mensaje (opcional)" : "¿Qué estás buscando?"}
          multiline
          value={mensaje}
          onChangeText={setMensaje}
          maxLength={1000}
          placeholder={params.unidad ? "Ej: ¿toman un usado en parte de pago?" : "Ej: una pick up diésel, hasta 100.000 km"}
        />
        <Notice>{error}</Notice>
        {canWhatsApp() ? (
          <Button
            variant="ghost"
            icon="logo-whatsapp"
            title="Prefiero escribir por WhatsApp"
            onPress={() => void openWhatsApp([unit ? `Hola, me interesa el ${fullTitle(unit)} que vi en Mi JD.` : "Hola, les escribo desde Mi JD.", mensaje.trim()].filter(Boolean).join(" "))}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  check: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.successSoft, alignItems: "center", justifyContent: "center" },
});
