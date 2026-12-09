import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import { PhotoSlot, PhotoSourceSheet } from "@/components/PhotoSlot";
import { FadeIn } from "@/components/motion";
import { Button, Chip, ChipRow, Field, Notice, Row, Screen, Section, Segmented, StickyBar, T, type IconName } from "@/components/ui";
import { color, radius, space } from "@/theme";

/** Fotos guiadas: las mismas vistas que se publican en el catalogo (la primera es la portada). */
const GUIDE: { label: string; icon: IconName }[] = [
  { label: "Portada", icon: "car-sport-outline" },
  { label: "Trasera", icon: "car-outline" },
  { label: "Lateral", icon: "car-sport-outline" },
  { label: "Interior", icon: "grid-outline" },
  { label: "Tablero (km)", icon: "speedometer-outline" },
  { label: "Detalles", icon: "search-outline" },
];
const MIN_PHOTOS = 3;
const FUELS = ["Nafta", "Diésel", "GNC", "Híbrido", "Eléctrico"];
const GEARBOXES = ["Manual", "Automática"];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "camera-outline", title: "Cargá tu auto", text: "Fotos, datos y cuánto pedís." },
  { icon: "shield-checkmark-outline", title: "Lo revisamos", text: "La agencia valida los datos y el precio." },
  { icon: "storefront-outline", title: "Se publica", text: "Aparece en el catálogo de Mi JD." },
];

function Done() {
  return (
    <Screen edges={["bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", gap: space.lg }}>
      <View style={styles.doneIcon}>
        <Ionicons name="checkmark" size={36} color={color.success} />
      </View>
      <T variant="title" center>Recibimos tu auto</T>
      <T tone="muted" center>
        La agencia revisa los datos y el precio. Cuando se apruebe, tu auto queda publicado en el catálogo y te avisamos con una notificación.
      </T>
      <View style={{ alignSelf: "stretch", gap: space.md, marginTop: space.lg }}>
        <Button title="Ver mis consultas" onPress={() => router.dismissTo("/(tabs)/consultas")} />
        <Button title="Volver al inicio" variant="ghost" onPress={() => router.dismissTo("/(tabs)")} />
      </View>
    </Screen>
  );
}

export default function Consignar() {
  const { refresh } = useSession();
  const { width } = useWindowDimensions();
  const [marca, setMarca] = useState("");
  const [modelo, setModelo] = useState("");
  const [version, setVersion] = useState("");
  const [anio, setAnio] = useState("");
  const [kilometros, setKilometros] = useState("");
  const [colorAuto, setColorAuto] = useState("");
  const [combustible, setCombustible] = useState("");
  const [caja, setCaja] = useState("");
  const [precio, setPrecio] = useState("");
  const [moneda, setMoneda] = useState<"USD" | "ARS">("USD");
  const [mensaje, setMensaje] = useState("");
  const [fotos, setFotos] = useState<(string | null)[]>(Array(GUIDE.length).fill(null));
  const [slot, setSlot] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const slotSize = Math.floor((Math.min(width, 520) - space.xl * 2 - space.md * 2) / 3);
  const photoCount = fotos.filter(Boolean).length;
  const thisYear = new Date().getFullYear();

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

  function validate() {
    if (!marca.trim() || !modelo.trim()) return "Completá marca y modelo.";
    const year = Number(anio);
    if (!year || year < 1950 || year > thisYear + 1) return "Revisá el año del auto.";
    if (!kilometros) return "Indicá los kilómetros.";
    if (!Number(precio)) return "Indicá cuánto pedís por el auto.";
    if (photoCount < MIN_PHOTOS) return `Sumá al menos ${MIN_PHOTOS} fotos (mejor si son las 6).`;
    return "";
  }

  async function submit() {
    const problem = validate();
    if (problem) {
      haptic.error();
      return setError(problem);
    }
    setLoading(true);
    setError("");
    try {
      await api.addRequest({
        tipo: "consignacion",
        mensaje: mensaje.trim(),
        datos: {
          marca: marca.trim(),
          modelo: modelo.trim(),
          version: version.trim(),
          anio: Number(anio),
          km: Number(kilometros),
          color: colorAuto.trim(),
          combustible,
          caja,
          precio: Number(precio),
          moneda,
        },
        fotos: fotos.filter(Boolean),
      });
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
            <Button title="Enviar para publicar" loading={loading} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <FadeIn>
          <LinearGradient colors={["#3A0E1C", "#1C1218", color.surface]} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.hero}>
            <T variant="micro" tone="faint">CONSIGNACIÓN DIGITAL</T>
            <T variant="headline">Vendé tu auto con Jesús Díaz</T>
            <T tone="muted">Lo publicamos en el catálogo de la app y nos ocupamos de los interesados.</T>
            <View style={{ gap: space.md, marginTop: space.sm }}>
              {STEPS.map((step, i) => (
                <Row key={step.title} gap={space.md}>
                  <View style={styles.stepIcon}>
                    <Ionicons name={step.icon} size={18} color={color.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">{`${i + 1}. ${step.title}`}</T>
                    <T variant="caption" tone="muted">{step.text}</T>
                  </View>
                </Row>
              ))}
            </View>
          </LinearGradient>
        </FadeIn>

        <Section title={`Fotos (${photoCount}/${GUIDE.length})`}>
          <T variant="caption" tone="muted">Con buena luz, de día y con el auto limpio. La portada es la foto principal de la publicación: mejor de frente y en diagonal.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
            {GUIDE.map((g, i) => (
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

        <Section title="Datos del auto">
          <Row gap={space.md} style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Field label="Marca" value={marca} onChangeText={setMarca} placeholder="Ej: Volkswagen" autoCapitalize="words" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Modelo" value={modelo} onChangeText={setModelo} placeholder="Ej: Amarok" autoCapitalize="words" />
            </View>
          </Row>
          <Field label="Versión (opcional)" value={version} onChangeText={setVersion} placeholder="Ej: Highline 4x4" />
          <Row gap={space.md} style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Field label="Año" keyboardType="number-pad" maxLength={4} value={anio} onChangeText={(t) => setAnio(t.replace(/\D/g, ""))} placeholder={`Ej: ${thisYear - 4}`} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Kilómetros" keyboardType="number-pad" value={kilometros} onChangeText={(t) => setKilometros(t.replace(/\D/g, ""))} placeholder="Ej: 45000" />
            </View>
          </Row>
          <Field label="Color (opcional)" value={colorAuto} onChangeText={setColorAuto} placeholder="Ej: Gris plata" autoCapitalize="sentences" />
          <View style={{ gap: 6 }}>
            <T variant="label" tone="muted">Combustible</T>
            <ChipRow>
              {FUELS.map((f) => (
                <Chip key={f} label={f} active={combustible === f} onPress={() => setCombustible(combustible === f ? "" : f)} />
              ))}
            </ChipRow>
          </View>
          <View style={{ gap: 6 }}>
            <T variant="label" tone="muted">Caja</T>
            <ChipRow>
              {GEARBOXES.map((g) => (
                <Chip key={g} label={g} active={caja === g} onPress={() => setCaja(caja === g ? "" : g)} />
              ))}
            </ChipRow>
          </View>
        </Section>

        <Section title="¿Cuánto pedís?">
          <Segmented<"USD" | "ARS"> options={[{ value: "USD", label: "Dólares" }, { value: "ARS", label: "Pesos" }]} value={moneda} onChange={setMoneda} />
          <Field
            label="Precio pretendido"
            keyboardType="number-pad"
            prefix={moneda === "USD" ? "US$" : "$"}
            value={precio ? Number(precio).toLocaleString("es-AR") : ""}
            onChangeText={(t) => setPrecio(t.replace(/\D/g, ""))}
            placeholder={moneda === "USD" ? "Ej: 18.500" : "Ej: 25.000.000"}
            hint="La agencia lo revisa con vos antes de publicar."
          />
          <Field
            label="Comentarios (opcional)"
            multiline
            value={mensaje}
            onChangeText={setMensaje}
            placeholder="Estado general, services hechos, detalles, si acepta permuta…"
          />
        </Section>

        <Notice>{error}</Notice>
      </Screen>
      <PhotoSourceSheet visible={slot !== null} onClose={() => setSlot(null)} onPick={(source) => void addPhoto(source)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, padding: space.xl, gap: space.xs, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: color.brandGlow },
  stepIcon: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: color.accentSoft, alignItems: "center", justifyContent: "center" },
  doneIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.successSoft, alignItems: "center", justifyContent: "center" },
});
