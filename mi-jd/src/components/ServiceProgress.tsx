import { View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, space } from "@/theme";
import { serviceStatus } from "@/lib/reminders";
import { serviceForecast } from "@/lib/usage";
import { dateShort, km } from "@/lib/format";
import type { Vehicle } from "@/lib/types";
import { Pill, ProgressBar, Row, T } from "./ui";

/** Barra del proximo service (por km o por tiempo, lo que este mas cerca): se llena igual que ServiceRing. Sin fondo propio. */
export function ServiceProgress({ vehicle }: { vehicle: Vehicle }) {
  const status = serviceStatus(vehicle);
  if (!status) return null;
  const forecast = serviceForecast(vehicle);
  const pill =
    status.level === "vencido"
      ? ({ label: "VENCIDO", tone: "danger" } as const)
      : status.level === "pronto"
        ? ({ label: "SE ACERCA", tone: "warning" } as const)
        : ({ label: "AL DÍA", tone: "success" } as const);
  const due = [dateShort(status.dueDate), status.dueKm !== null ? km(status.dueKm) : ""].filter(Boolean).join(" o ");

  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T variant="label" tone="muted">{status.title}</T>
        <Pill label={pill.label} tone={pill.tone} />
      </Row>
      <ProgressBar value={status.progress} tone={status.level === "vencido" ? "danger" : status.level === "pronto" ? "warning" : "success"} />
      <T variant="bodyStrong">{status.detail}</T>
      <T variant="caption" tone="faint">Hasta el {due}</T>
      {forecast ? (
        <Row style={{ alignItems: "flex-start", marginTop: space.xs }}>
          <Ionicons name="trending-up" size={16} color={color.textMuted} style={{ marginTop: 1 }} />
          <T variant="caption" tone="muted" style={{ flex: 1 }}>
            {`Hacés unos ${km(Math.max(50, Math.round(forecast.pace / 50) * 50))} por mes. A ese ritmo te toca cerca del ${dateShort(forecast.date)}.`}
          </T>
        </Row>
      ) : null}
    </View>
  );
}
