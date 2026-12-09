import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { currentKm } from "@/lib/reminders";
import { km, RECORD_ICONS, RECORD_LABELS, today } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { RecordType } from "@/lib/types";
import { PhotoSlot, PhotoSourceSheet } from "@/components/PhotoSlot";
import { toast } from "@/components/Toast";
import { Button, Chip, ChipRow, Field, Notice, Row, Screen, StickyBar, T } from "@/components/ui";
import { color, space } from "@/theme";

const TYPES = Object.keys(RECORD_LABELS) as RecordType[];

/** Fecha que escribe la persona: acepta 25/11/2026 o 2026-11-25. */
function parseDate(value: string) {
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  const iso = `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return Number.isNaN(new Date(`${iso}T12:00:00`).getTime()) ? null : iso;
}

function toDisplay(iso: string) {
  return iso.split("-").reverse().join("/");
}

function daysAgo(n: number) {
  const d = new Date(Date.now() - n * 86400000);
  return toDisplay(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
}

const PLACEHOLDER: Partial<Record<RecordType, string>> = {
  service: "Ej: cambio de aceite y filtros",
  reparacion: "Ej: cambio de pastillas de freno",
  cubiertas: "Ej: 4 cubiertas nuevas, alineación y balanceo",
  bateria: "Ej: batería nueva 65 Ah",
  vtv: "Ej: aprobada sin observaciones",
};

export default function Registro() {
  const params = useLocalSearchParams<{ vehicleId?: string; tipo?: string }>();
  const { me, vehicle, refresh } = useSession();
  const vehicleId = params.vehicleId || vehicle?.id || "";
  const target = me?.vehicles.find((v) => v.id === vehicleId) ?? vehicle;
  const kmNow = target ? currentKm(target) : null;
  const [tipo, setTipo] = useState<RecordType>(TYPES.includes(params.tipo as RecordType) ? (params.tipo as RecordType) : "service");
  const [fecha, setFecha] = useState(toDisplay(today()));
  const [kilometros, setKilometros] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [taller, setTaller] = useState("");
  const [costo, setCosto] = useState("");
  const [vencimiento, setVencimiento] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function addPhoto(source: "camera" | "library") {
    setPicking(false);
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
      haptic.success();
      toast(tipo === "km" ? "Kilometraje actualizado." : "Guardado en la libreta.");
      await refresh();
      router.back();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setLoading(false);
    }
  }

  const simple = tipo === "km";
  const kmTyped = Number(kilometros || 0);
  const kmWarning = kmNow && kmTyped && kmTyped < kmNow ? `Es menos de lo último que cargaste (${km(kmNow)}). Revisá el número.` : undefined;
  const kmField = (
    <Field
      label={simple ? "Kilómetros actuales" : "Kilómetros (opcional)"}
      keyboardType="number-pad"
      value={kilometros}
      onChangeText={(t) => setKilometros(t.replace(/\D/g, ""))}
      placeholder={kmNow ? String(kmNow) : "Ej: 45000"}
      error={kmWarning}
      autoFocus={simple}
    />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title={simple ? "Actualizar kilometraje" : "Guardar en la libreta"} loading={loading} disabled={!vehicleId} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <View style={{ marginRight: -space.xl }}>
          <ChipRow>
            {TYPES.map((t) => <Chip key={t} icon={RECORD_ICONS[t]} label={RECORD_LABELS[t]} active={tipo === t} onPress={() => setTipo(t)} />)}
          </ChipRow>
        </View>

        {simple ? (
          <T tone="muted">Con los kilómetros al día te avisamos a tiempo del próximo service.{kmNow ? ` Último dato: ${km(kmNow)}.` : ""}</T>
        ) : null}

        {simple ? kmField : null}
        <View style={{ gap: space.sm }}>
          <Field label="Fecha" value={fecha} onChangeText={setFecha} placeholder="25/11/2026" keyboardType="numbers-and-punctuation" />
          <Row>
            <Chip label="Hoy" active={fecha === daysAgo(0)} onPress={() => setFecha(daysAgo(0))} />
            <Chip label="Ayer" active={fecha === daysAgo(1)} onPress={() => setFecha(daysAgo(1))} />
          </Row>
        </View>
        {!simple ? kmField : null}

        {tipo === "vtv" ? <Field label="Vence" value={vencimiento} onChangeText={setVencimiento} placeholder="25/11/2027" keyboardType="numbers-and-punctuation" hint="Te avisamos un mes antes." /> : null}

        {!simple ? (
          <>
            <Field label="Qué se hizo" value={descripcion} onChangeText={setDescripcion} placeholder={PLACEHOLDER[tipo] ?? "Detalle"} multiline />
            <Field label="Taller (opcional)" value={taller} onChangeText={setTaller} placeholder="Ej: Taller Oficial" />
            <Field label="Costo (opcional)" prefix="$" keyboardType="number-pad" value={costo} onChangeText={(t) => setCosto(t.replace(/\D/g, ""))} />
            <View style={{ gap: 6 }}>
              <T variant="label" tone="muted">Comprobante (opcional)</T>
              <PhotoSlot uri={foto} label="Factura o ticket" icon="receipt-outline" size={150} onAdd={() => setPicking(true)} onRemove={() => setFoto(null)} />
            </View>
          </>
        ) : null}

        <Notice>{error}</Notice>
      </Screen>
      <PhotoSourceSheet visible={picking} onClose={() => setPicking(false)} onPick={(source) => void addPhoto(source)} />
    </KeyboardAvoidingView>
  );
}
