import { View } from "react-native";
import { space } from "@/theme";
import { serviceStatus } from "@/lib/reminders";
import { dateShort } from "@/lib/format";
import type { Vehicle } from "@/lib/types";
import { Pill, ProgressBar, Row, T } from "./ui";

/** Barra del proximo service (por km o por tiempo, lo que este mas cerca). Sin fondo propio. */
export function ServiceProgress({ vehicle }: { vehicle: Vehicle }) {
  const status = serviceStatus(vehicle);
  if (!status) return null;
  const pill =
    status.level === "vencido"
      ? ({ label: "VENCIDO", tone: "danger" } as const)
      : status.level === "pronto"
        ? ({ label: "SE ACERCA", tone: "warning" } as const)
        : ({ label: "AL DÍA", tone: "success" } as const);
  const due = [dateShort(status.dueDate), status.dueKm !== null ? `${status.dueKm.toLocaleString("es-AR")} km` : ""].filter(Boolean).join(" o ");

  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T variant="label" tone="muted">{status.title}</T>
        <Pill label={pill.label} tone={pill.tone} />
      </Row>
      <ProgressBar value={status.progress} tone={status.level === "vencido" ? "danger" : status.level === "pronto" ? "warning" : "default"} />
      <T variant="bodyStrong">{status.detail}</T>
      <T variant="caption" tone="faint">Hasta el {due}</T>
    </View>
  );
}
