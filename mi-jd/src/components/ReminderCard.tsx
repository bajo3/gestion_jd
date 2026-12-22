import { View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space } from "@/theme";
import type { Reminder } from "@/lib/reminders";
import { Button, Surface, T, type IconName } from "./ui";

const LEVEL = {
  vencido: { fg: color.danger, bg: color.dangerSoft },
  pronto: { fg: color.warning, bg: color.warningSoft },
  info: { fg: color.textMuted, bg: color.elevated },
};

export function reminderIcon(r: Reminder): IconName {
  if (r.action === "km") return "speedometer-outline";
  if (r.id.endsWith("-vtv")) return "shield-checkmark-outline";
  if (r.id.endsWith("-cuota")) return "card-outline";
  return "construct-outline";
}

export function ReminderCard({ reminder }: { reminder: Reminder }) {
  const level = LEVEL[reminder.level];
  const action = reminder.action;
  return (
    <Surface style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
      <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: level.bg, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={reminderIcon(reminder)} size={20} color={level.fg} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{reminder.title}</T>
        <T variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>{reminder.detail}</T>
        {action ? (
          <Button
            size="md"
            variant="secondary"
            title={action === "km" ? "Actualizar km" : "Cargar service hecho"}
            style={{ alignSelf: "flex-start", marginTop: space.sm, paddingHorizontal: space.lg }}
            onPress={() => router.push({ pathname: "/registro", params: { vehicleId: reminder.vehicleId, tipo: action } })}
          />
        ) : null}
      </View>
    </Surface>
  );
}
