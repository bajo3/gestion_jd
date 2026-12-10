import { useState } from "react";
import { KeyboardAvoidingView, Platform, View, useWindowDimensions } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { vehicleName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { RequestType } from "@/lib/types";
import { PhotoSlot, PhotoSourceSheet } from "@/components/PhotoSlot";
import { Button, Chip, ChipRow, Field, Notice, Screen, Section, Segmented, StickyBar, T, type IconName } from "@/components/ui";
import { color, space } from "@/theme";

type Tipo = Exclude<RequestType, "consulta_unidad" | "consignacion">;
const TYPES: { value: Tipo; label: string }[] = [
  { value: "postventa", label: "Consulta" },
  { value: "reclamo", label: "Reclamo" },
  { value: "tasacion", label: "Tasación" },
];

/** Fotos guiadas para tasar (asi la agencia recibe siempre las mismas vistas). */
const GUIDE: { label: string; icon: IconName }[] = [
  { label: "Frente", icon: "car-outline" },
  { label: "Trasera", icon: "car-outline" },
  { label: "Lateral", icon: "car-sport-outline" },
  { label: "Interior", icon: "grid-outline" },
  { label: "Tablero (km)", icon: "speedometer-outline" },
  { label: "Detalles", icon: "search-outline" },
];
const FREE_SLOTS = 6;

const TITLES: Record<Tipo, string> = { postventa: "Nueva consulta", reclamo: "Nuevo reclamo", tasacion: "Cotizar mi auto" };
const SUBMIT: Record<Tipo, string> = { postventa: "Enviar consulta", reclamo: "Enviar reclamo", tasacion: "Pedir cotización" };

function Done({ tipo }: { tipo: Tipo }) {
  return (
    <Screen edges={["bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", gap: space.lg }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: color.successSoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="checkmark" size={36} color={color.success} />
      </View>
      <T variant="title" center>{tipo === "tasacion" ? "Pedido de cotización enviado" : "Consulta enviada"}</T>
      <T tone="muted" center>
        {tipo === "tasacion"
          ? "Un tasador mira las fotos y te pasa un valor orientativo. Te avisamos con una notificación."
          : "Te respondemos por la app y te avisamos con una notificación."}
      </T>
      <View style={{ alignSelf: "stretch", gap: space.md, marginTop: space.lg }}>
        <Button title="Ver mis consultas" onPress={() => router.dismissTo("/(tabs)/consultas")} />
        <Button title="Volver al inicio" variant="ghost" onPress={() => router.dismissTo("/(tabs)")} />
      </View>
    </Screen>
  );
}

export default function NuevaConsulta() {
  const params = useLocalSearchParams<{ tipo?: string; unidad?: string; mensaje?: string }>();
  const { me, vehicle, refresh } = useSession();
  const { width } = useWindowDimensions();
  const [tipo, setTipo] = useState<Tipo>(TYPES.some((t) => t.value === params.tipo) ? (params.tipo as Tipo) : "postventa");
  const [vehicleId, setVehicleId] = useState(vehicle?.id ?? "");
  const [mensaje, setMensaje] = useState(params.mensaje ?? (params.unidad ? `Quiero entregarlo como parte de pago del ${params.unidad}.` : ""));
  const [kilometros, setKilometros] = useState("");
  const [fotos, setFotos] = useState<(string | null)[]>(Array(FREE_SLOTS).fill(null));
  const [slot, setSlot] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const slotSize = Math.floor((Math.min(width, 520) - space.xl * 2 - space.md * 2) / 3);
  const needsText = tipo !== "tasacion";
  const photoCount = fotos.filter(Boolean).length;

  async function addPhoto(source: "camera" | "library") {
    const index = slot;
    setSlot(null);
    if (index === null) return;
    try {
      const photo = await pickPhoto(source);
      if (photo) setFotos((current) => current.map((f, i) => (i === index ? photo : f)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo agregar la foto.");
    }
  }

  async function submit() {
    if (needsText && !mensaje.trim()) return setError("Contanos en qué te podemos ayudar.");
    if (tipo === "tasacion" && !kilometros) return setError("Indicá los kilómetros para poder cotizar.");
    setLoading(true);
    setError("");
    try {
      await api.addRequest({ tipo, vehicle_id: vehicleId || null, mensaje, kilometros, fotos: fotos.filter(Boolean) });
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

  if (done) return <Done tipo={tipo} />;

  const labels = tipo === "tasacion" ? GUIDE : GUIDE.map((_, i) => ({ label: `Foto ${i + 1}`, icon: "camera-outline" as IconName }));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title={SUBMIT[tipo]} loading={loading} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <Stack.Screen options={{ title: TITLES[tipo] }} />
        <Segmented<Tipo> options={TYPES} value={tipo} onChange={setTipo} />

        {tipo === "tasacion" ? (
          <T tone="muted">Sacale fotos al auto con buena luz, siguiendo la guía. Con eso y los kilómetros te pasamos un valor orientativo, sin compromiso.</T>
        ) : tipo === "reclamo" ? (
          <T tone="muted">Contanos qué pasó con el mayor detalle posible. Si sirve, sumá fotos.</T>
        ) : null}

        {(me?.vehicles.length ?? 0) > 1 ? (
          <Section title="¿Sobre qué auto?">
            <ChipRow>
              {me!.vehicles.map((v) => (
                <Chip key={v.id} icon="car-sport-outline" label={v.license_plate || vehicleName(v)} active={vehicleId === v.id} onPress={() => setVehicleId(v.id)} />
              ))}
            </ChipRow>
          </Section>
        ) : null}

        {tipo === "tasacion" ? (
          <Field label="Kilómetros actuales" keyboardType="number-pad" value={kilometros} onChangeText={(t) => setKilometros(t.replace(/\D/g, ""))} placeholder="Ej: 45000" />
        ) : null}

        <Field
          label={needsText ? "Tu consulta" : "Comentarios (opcional)"}
          multiline
          value={mensaje}
          onChangeText={setMensaje}
          placeholder={tipo === "reclamo" ? "¿Qué pasó y desde cuándo?" : tipo === "tasacion" ? "Estado general, detalles, si tiene algún arreglo…" : "¿En qué te ayudamos?"}
        />

        <Section title={tipo === "tasacion" ? `Fotos del auto (${photoCount}/${FREE_SLOTS})` : "Fotos (opcional)"}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            {labels.map((g, i) => (
              <PhotoSlot
                key={g.label}
                uri={fotos[i]}
                label={g.label}
                icon={g.icon}
                size={slotSize}
                onAdd={() => setSlot(i)}
                onRemove={() => setFotos((current) => current.map((f, j) => (j === i ? null : f)))}
              />
            ))}
          </View>
        </Section>

        <Notice>{error}</Notice>
      </Screen>
      <PhotoSourceSheet visible={slot !== null} onClose={() => setSlot(null)} onPick={(source) => void addPhoto(source)} />
    </KeyboardAvoidingView>
  );
}
