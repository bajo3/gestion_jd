import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { vehicleName } from "@/lib/format";
import type { RequestType } from "@/lib/types";
import { Button, Chip, ErrorText, Field, P, Row, Screen, colors } from "@/components/ui";

const TYPES: { value: RequestType; label: string }[] = [
  { value: "postventa", label: "Consulta" },
  { value: "reclamo", label: "Reclamo" },
  { value: "tasacion", label: "Tasación" },
];
const MAX_PHOTOS = 6;

export default function NuevaConsulta() {
  const params = useLocalSearchParams<{ tipo?: string }>();
  const { me, vehicle, refresh } = useSession();
  const [tipo, setTipo] = useState<RequestType>(TYPES.some((t) => t.value === params.tipo) ? (params.tipo as RequestType) : "postventa");
  const [vehicleId, setVehicleId] = useState(vehicle?.id ?? "");
  const [mensaje, setMensaje] = useState("");
  const [kilometros, setKilometros] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function addPhoto(source: "camera" | "library") {
    try {
      const photo = await pickPhoto(source);
      if (photo) setFotos((current) => [...current, photo].slice(0, MAX_PHOTOS));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo agregar la foto.");
    }
  }

  async function submit() {
    setLoading(true);
    setError("");
    try {
      await api.addRequest({ tipo, vehicle_id: vehicleId || null, mensaje, kilometros, fotos });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setLoading(false);
    }
  }

  const needsText = tipo !== "tasacion";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={[]}>
        <Row>
          {TYPES.map((t) => <Chip key={t.value} label={t.label} active={tipo === t.value} onPress={() => setTipo(t.value)} />)}
        </Row>
        {tipo === "tasacion" ? <P muted>Contanos cuántos km tiene y mandanos fotos. Te respondemos con una cotización orientativa.</P> : null}
        {(me?.vehicles.length ?? 0) > 1 ? (
          <Row>
            {me!.vehicles.map((v) => <Chip key={v.id} label={v.license_plate || vehicleName(v)} active={vehicleId === v.id} onPress={() => setVehicleId(v.id)} />)}
          </Row>
        ) : null}
        {tipo === "tasacion" ? <Field label="Kilómetros actuales" keyboardType="number-pad" value={kilometros} onChangeText={setKilometros} /> : null}
        <Field
          label={needsText ? "Contanos" : "Comentario (opcional)"}
          multiline
          value={mensaje}
          onChangeText={setMensaje}
          placeholder={tipo === "reclamo" ? "¿Qué pasó?" : tipo === "tasacion" ? "Estado, detalles, si tiene algún arreglo…" : "¿En qué te ayudamos?"}
        />
        <Row>
          {fotos.map((f, i) => (
            <Pressable key={i} onLongPress={() => setFotos((c) => c.filter((_, j) => j !== i))}>
              <Image source={{ uri: f }} style={{ width: 72, height: 72, borderRadius: 10 }} />
            </Pressable>
          ))}
        </Row>
        {fotos.length ? <Text style={{ color: colors.muted, fontSize: 12 }}>Mantené apretada una foto para sacarla.</Text> : null}
        {fotos.length < MAX_PHOTOS ? (
          <Row>
            <Button variant="secondary" title="Sacar foto" style={{ flex: 1 }} onPress={() => void addPhoto("camera")} />
            <Button variant="secondary" title="De la galería" style={{ flex: 1 }} onPress={() => void addPhoto("library")} />
          </Row>
        ) : null}
        <ErrorText>{error}</ErrorText>
        <Button title="Enviar" loading={loading} disabled={needsText && !mensaje.trim()} onPress={() => void submit()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
