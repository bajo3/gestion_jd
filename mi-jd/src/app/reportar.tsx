import { useState } from "react";
import { KeyboardAvoidingView, Platform, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { deviceInfo, deviceLine } from "@/lib/deviceInfo";
import { haptic } from "@/lib/haptics";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { PhotoSlot } from "@/components/PhotoSlot";
import { Button, Chip, ChipRow, Field, Notice, Screen, Section, StickyBar, T } from "@/components/ui";
import { color, radius, space } from "@/theme";

/** Dónde pasó: ayuda a encontrarlo rápido. Es opcional. */
const PLACES = ["Inicio", "Mi auto", "Libreta", "Catálogo", "Consultas", "Notificaciones", "Ingreso o huella", "Otra cosa"];
const SHOTS = 3;

function Done() {
  return (
    <Screen edges={["bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", gap: space.lg }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: color.successSoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="checkmark" size={36} color={color.success} />
      </View>
      <T variant="title" center>¡Gracias por avisarnos!</T>
      <T tone="muted" center>Lo revisamos y lo arreglamos en la próxima versión. Si necesitamos algo más, te escribimos por la app.</T>
      <View style={{ alignSelf: "stretch", gap: space.md, marginTop: space.lg }}>
        <Button title="Volver" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

export default function Reportar() {
  const { refresh } = useSession();
  const { width } = useWindowDimensions();
  const [seccion, setSeccion] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [fotos, setFotos] = useState<(string | null)[]>(Array(SHOTS).fill(null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [info] = useState(deviceInfo);

  const slotSize = Math.floor((Math.min(width, 520) - space.xl * 2 - space.md * 2) / 3);

  async function addShot(index: number) {
    try {
      const photo = await pickPhoto("library");
      if (photo) setFotos((current) => current.map((f, i) => (i === index ? photo : f)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo agregar la captura.");
    }
  }

  async function submit() {
    if (!mensaje.trim()) return setError("Contanos qué pasó.");
    setLoading(true);
    setError("");
    try {
      await api.addRequest({ tipo: "problema", mensaje, fotos: fotos.filter(Boolean), datos: { ...info, seccion: seccion || null } });
      haptic.success();
      await refresh();
      setDone(true);
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setLoading(false);
    }
  }

  if (done) return <Done />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title="Enviar reporte" icon="send-outline" loading={loading} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start", padding: space.lg, borderRadius: radius.lg, backgroundColor: color.surface }}>
          <Ionicons name="flask-outline" size={22} color={color.accent} />
          <T tone="muted" style={{ flex: 1 }}>Mi JD está en beta. Si algo no anda, se ve raro o no se entiende, contanos y lo arreglamos.</T>
        </View>

        <Section title="¿Dónde pasó? (opcional)">
          <View style={{ marginRight: -space.xl }}>
            <ChipRow>
              {PLACES.map((p) => <Chip key={p} label={p} active={seccion === p} onPress={() => setSeccion(seccion === p ? "" : p)} />)}
            </ChipRow>
          </View>
        </Section>

        <Field
          label="¿Qué pasó?"
          multiline
          value={mensaje}
          onChangeText={setMensaje}
          placeholder="Qué estabas haciendo, qué esperabas y qué pasó. Ej: toqué Guardar en la libreta y quedó cargando."
        />

        <Section title="Capturas de pantalla (opcional)">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            {fotos.map((uri, i) => (
              <PhotoSlot
                key={i}
                uri={uri}
                label={`Captura ${i + 1}`}
                icon="image-outline"
                size={slotSize}
                onAdd={() => void addShot(i)}
                onRemove={() => setFotos((current) => current.map((f, j) => (j === i ? null : f)))}
              />
            ))}
          </View>
        </Section>

        <T variant="caption" tone="faint">Se envía también tu teléfono y la versión de la app: {deviceLine(info)}.</T>

        <Notice>{error}</Notice>
      </Screen>
    </KeyboardAvoidingView>
  );
}
