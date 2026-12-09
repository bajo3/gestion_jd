import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { RECORD_LABELS, today } from "@/lib/format";
import type { RecordType } from "@/lib/types";
import { Button, Chip, ErrorText, Field, P, Row, Screen } from "@/components/ui";

const TYPES = Object.keys(RECORD_LABELS) as RecordType[];

/** Fecha que escribe la persona: acepta 25/11/2026 o 2026-11-25. */
function parseDate(value: string) {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function toDisplay(iso: string) {
  return iso.split("-").reverse().join("/");
}

export default function Registro() {
  const params = useLocalSearchParams<{ vehicleId?: string; tipo?: string }>();
  const { vehicle, refresh } = useSession();
  const vehicleId = params.vehicleId || vehicle?.id || "";
  const [tipo, setTipo] = useState<RecordType>(TYPES.includes(params.tipo as RecordType) ? (params.tipo as RecordType) : "service");
  const [fecha, setFecha] = useState(toDisplay(today()));
  const [kilometros, setKilometros] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [taller, setTaller] = useState("");
  const [costo, setCosto] = useState("");
  const [vencimiento, setVencimiento] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function addPhoto(source: "camera" | "library") {
    try {
      const photo = await pickPhoto(source);
      if (photo) setFoto(photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo agregar la foto.");
    }
  }

  async function submit() {
    const isoFecha = parseDate(fecha);
    if (!isoFecha) return setError("Escribí la fecha como 25/11/2026.");
    const isoVence = vencimiento ? parseDate(vencimiento) : null;
    if (vencimiento && !isoVence) return setError("Escribí el vencimiento como 25/11/2027.");
    if (tipo === "km" && !kilometros) return setError("Indicá los kilómetros.");
    setLoading(true);
    setError("");
    try {
      await api.addRecord({ vehicle_id: vehicleId, tipo, fecha: isoFecha, kilometros, descripcion, taller, costo, vencimiento: isoVence, foto });
      await refresh();
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setLoading(false);
    }
  }

  const simple = tipo === "km";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={[]}>
        <Row>
          {TYPES.map((t) => <Chip key={t} label={RECORD_LABELS[t]} active={tipo === t} onPress={() => setTipo(t)} />)}
        </Row>
        <Field label="Fecha" value={fecha} onChangeText={setFecha} placeholder="25/11/2026" keyboardType="numbers-and-punctuation" />
        <Field label={simple ? "Kilómetros actuales" : "Kilómetros (opcional)"} keyboardType="number-pad" value={kilometros} onChangeText={setKilometros} />
        {tipo === "vtv" ? <Field label="Vence" value={vencimiento} onChangeText={setVencimiento} placeholder="25/11/2027" keyboardType="numbers-and-punctuation" /> : null}
        {!simple ? (
          <>
            <Field label="Detalle" value={descripcion} onChangeText={setDescripcion} placeholder="Ej: cambio de aceite y filtros" multiline />
            <Field label="Taller (opcional)" value={taller} onChangeText={setTaller} />
            <Field label="Costo (opcional)" keyboardType="number-pad" value={costo} onChangeText={setCosto} />
            {foto ? <Image source={{ uri: foto }} style={{ width: 120, height: 120, borderRadius: 12 }} /> : null}
            <P muted>Foto del comprobante (opcional)</P>
            <Row>
              <Button variant="secondary" title="Sacar foto" style={{ flex: 1 }} onPress={() => void addPhoto("camera")} />
              <Button variant="secondary" title="De la galería" style={{ flex: 1 }} onPress={() => void addPhoto("library")} />
            </Row>
          </>
        ) : null}
        <ErrorText>{error}</ErrorText>
        <Button title="Guardar" loading={loading} disabled={!vehicleId} onPress={() => void submit()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
