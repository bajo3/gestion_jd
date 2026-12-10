import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space } from "@/theme";
import { km, money, relative, REQUEST_LABELS } from "@/lib/format";
import type { ClientRequest, RequestType } from "@/lib/types";
import { Button, Divider, Pill, Row, Surface, T, type IconName } from "./ui";

const ICONS: Record<RequestType, IconName> = {
  postventa: "chatbubble-ellipses-outline",
  reclamo: "alert-circle-outline",
  tasacion: "pricetag-outline",
  consulta_unidad: "car-sport-outline",
  consignacion: "storefront-outline",
  problema: "bug-outline",
};

const STEPS = ["Enviada", "En curso", "Respondida"];
const CONSIGN_STEPS = ["Enviada", "En revisión", "Publicada"];

function Stepper({ step, steps = STEPS }: { step: number; steps?: string[] }) {
  return (
    <View style={{ gap: 6 }} accessibilityLabel={`Estado: ${steps[step]}`}>
      <View style={styles.track}>
        {steps.map((_, i) => {
          const done = i < step || (i === step && step === steps.length - 1);
          const current = i === step && !done;
          return (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", flex: i === 0 ? 0 : 1 }}>
              {i > 0 ? <View style={[styles.line, i <= step && styles.lineDone]} /> : null}
              <Ionicons
                name={done ? "checkmark-circle" : current ? "radio-button-on" : "ellipse-outline"}
                size={18}
                color={done || current ? color.brand : color.line}
              />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {steps.map((label, i) => (
          <T key={label} variant="micro" tone={i <= step ? "default" : "faint"}>{label.toUpperCase()}</T>
        ))}
      </View>
    </View>
  );
}

/** Consulta con su estado y, si llego, la respuesta de la agencia. */
export function RequestCard({ request, unread, unitTitle }: { request: ClientRequest; unread?: boolean; unitTitle?: string }) {
  const consign = request.tipo === "consignacion";
  const published = consign && Boolean(request.price_list_id) && request.estado === "resuelta";
  const step = consign
    ? published ? 2 : request.estado === "nueva" ? 0 : 1
    : request.estado === "nueva" ? 0 : request.estado === "en_curso" ? 1 : 2;
  const closed = request.estado === "descartada";
  const car = consign && request.datos
    ? [request.datos.marca, request.datos.modelo, request.datos.version, request.datos.anio].filter(Boolean).join(" ")
    : "";
  return (
    <Surface style={{ gap: space.md }}>
      <Row gap={space.md} style={{ alignItems: "flex-start" }}>
        <View style={styles.icon}>
          <Ionicons name={ICONS[request.tipo]} size={19} color={color.text} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong">{REQUEST_LABELS[request.tipo]}</T>
          <T variant="caption" tone="faint">
            {[relative(request.created_at), request.kilometros !== null ? km(request.kilometros) : "", unitTitle ?? ""].filter(Boolean).join(" · ")}
          </T>
        </View>
        {closed ? <Pill label="CERRADA" /> : unread ? <Pill label="NUEVA RESPUESTA" tone="accent" /> : null}
      </Row>
      {car ? (
        <View style={{ gap: 2 }}>
          <T variant="bodyStrong">{car}</T>
          <T variant="caption" tone="muted">{`Pedís ${money(request.datos!.precio, request.datos!.moneda)}`}</T>
        </View>
      ) : null}
      {request.mensaje ? <T tone="muted" numberOfLines={4}>{request.mensaje}</T> : null}
      {!closed ? <Stepper step={step} steps={consign ? CONSIGN_STEPS : STEPS} /> : null}
      {published ? (
        <Button
          title="Ver mi publicación"
          variant="ghost"
          onPress={() => router.push({ pathname: "/unidad/[id]", params: { id: request.price_list_id! } })}
        />
      ) : null}
      {request.respuesta ? (
        <>
          <Divider />
          <View style={{ gap: 6 }}>
            <Row>
              <View style={styles.jd}>
                <T variant="micro" style={{ color: color.onBrand }}>JD</T>
              </View>
              <T variant="label">Respuesta de la agencia</T>
              <T variant="caption" tone="faint">{relative(request.updated_at)}</T>
            </Row>
            <T>{request.respuesta}</T>
          </View>
        </>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  icon: { width: 38, height: 38, borderRadius: radius.md, backgroundColor: color.elevated, alignItems: "center", justifyContent: "center" },
  track: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  line: { flex: 1, height: 2, backgroundColor: color.line, marginHorizontal: 2 },
  lineDone: { backgroundColor: color.brand },
  jd: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.brand, alignItems: "center", justifyContent: "center" },
});
